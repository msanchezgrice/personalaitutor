import {
  createHash,
  createHmac,
  timingSafeEqual,
  randomUUID,
} from "node:crypto";
import { liveOrders } from "./job-pass-orders.mjs";
const digest = (s) => createHash("sha256").update(s).digest("hex");
function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
export const liveOrigin = "https://www.myaiskilltutor.com";
export const pass = {
  days: 30,
  amount: 1900,
  currency: "usd",
  sku: "job-search-pass-30-v1",
};
export const allowedAccount = (id) =>
  typeof id === "string" &&
  digest(id) ===
    "c044bf136822b387572c62e51883d5fbe1195c88da445aab562cc28ad890886e";
export const sandboxId =
  "592dab971e396a26fba59d734500fe66ea6e7b65a0a9d688ee255c60b0cfa019";
export const prices = Object.freeze({
  live: "price_1Un2HSBtpRI57wXop7gNAAYE",
  sandbox: "price_1Un2JYRkWm5emKf9YvRJNkIu",
});
export function params(origin, sid, id, nonce) {
  const data = {
    mode: "payment",
    success_url: origin + "/?checkout={CHECKOUT_SESSION_ID}",
    cancel_url: origin + "/?cancelled=1",
    client_reference_id: sid,
    "allowed_payment_method_types[0]": "card",
    "branding_settings[display_name]": "My AI Skill Tutor",
    "branding_settings[button_color]": "#2545EE",
    "line_items[0][price_data][unit_amount]": String(pass.amount),
    "line_items[0][price_data][currency]": pass.currency,
    "line_items[0][price_data][product_data][name]":
      "My AI Skill Tutor · 30-day job search pass",
    "line_items[0][quantity]": "1",
    "metadata[product]": pass.sku,
    "metadata[draft]": id,
    "metadata[attempt]": nonce,
    "payment_intent_data[metadata][product]": pass.sku,
  };
  return new URLSearchParams(data);
}
export function checkPaid(x, order, live = false) {
  if (
    !order ||
    x.id !== order.id ||
    x.livemode !== live ||
    x.mode !== "payment" ||
    x.status !== "complete" ||
    x.payment_status !== "paid" ||
    x.amount_total !== pass.amount ||
    x.currency !== pass.currency ||
    x.client_reference_id !== order.sid ||
    x.metadata?.product !== pass.sku ||
    x.metadata?.attempt !== order.nonce ||
    x.metadata?.draft !== order.job ||
    typeof x.payment_intent !== "string" ||
    !x.payment_intent.startsWith("pi_")
  )
    fail(409, "Payment has not been verified. No access change was made.");
  return true;
}
export function verifySignature(raw, header, secret, now = Date.now()) {
  if (!secret || !header) fail(400, "Signature required.");
  const fields = header.split(","),
    ts = Number(fields.find((x) => x.startsWith("t="))?.slice(2));
  if (!Number.isSafeInteger(ts) || Math.abs(ts * 1000 - now) > 300000)
    fail(400, "Invalid timestamp.");
  const expected = createHmac("sha256", secret)
    .update(ts + "." + raw)
    .digest();
  if (
    !fields
      .filter((x) => /^v1=[a-f\d]{64}$/.test(x))
      .some((x) => timingSafeEqual(expected, Buffer.from(x.slice(3), "hex")))
  )
    fail(400, "Invalid signature.");
  return JSON.parse(raw);
}
export function createPassClient({
  origin,
  local,
  cliKey = () => undefined,
  storageRequest = fetch,
  env = process.env,
  request = fetch,
  verifyAccount = allowedAccount,
}) {
  let approved;
  const sandbox =
    env.AITUTOR_ISOLATED_SANDBOX === "1" &&
    origin.startsWith("http://127.0.0.1:");
  const live = env.CAREER_LIVE_PAYMENTS === "enabled" && origin === liveOrigin;
  const orders = live ? liveOrders(env, storageRequest) : local;
  if (!orders) throw Error("Missing job pass storage");

  const checkId = (id) =>
    new RegExp(live ? "^cs_live_\\w+$" : "^cs_test_\\w+$").test(id);
  function checkoutBody(sid, job, nonce) {
    let data = params(origin, sid, job, nonce);
    if (live || sandbox) {
      for (let k of Array.from(data.keys()))
        if (k.startsWith("line_items[0][price_data]")) data.delete(k);
      data.set("line_items[0][price]", live ? prices.live : prices.sandbox);
    }
    return data;
  }
  function getKey() {
    const key = live
      ? env.STRIPE_SECRET_KEY
      : sandbox
        ? cliKey(true)
        : env.AITUTOR_STRIPE_TEST_KEY || cliKey(false);
    if (!(live ? /^(sk|rk)_live_/ : /^(sk|rk|rkcs)_test_/).test(key || ""))
      fail(503, "Checkout is unavailable. No payment has been started.");
    return key;
  }
  async function call(path, options = {}, key = getKey()) {
    const response = await request("https://api.stripe.com/v1/" + path, {
      ...options,
      headers: { ...options.headers, Authorization: "Bearer " + key },
      signal: AbortSignal.timeout(26000),
    });
    if (!response.ok)
      fail(
        503,
        "Stripe could not verify this request (" +
          response.status +
          "). No access change was made.",
      );
    return response.json();
  }
  async function ensure() {
    const k = getKey();
    if (approved === digest(k)) return;
    const account = await call("account", {}, k);
    if (
      !(sandbox ? digest(account.id) === sandboxId : verifyAccount(account.id))
    )
      fail(403, "Connect the correct My AI Skill Tutor account.");
    approved = digest(k);
  }
  async function ready() {
    try {
      await ensure();
      return true;
    } catch {
      return false;
    }
  }
  async function checkout(sid, job) {
    await ensure();
    if (await orders.expiry(sid)) fail(409, "Your pass is already active.");
    const prev = await orders.previous(sid, job);
    if (prev) {
      const saved = await call("checkout/sessions/" + prev.id);
      if (
        saved.status === "open" &&
        saved.livemode === live &&
        saved.url?.startsWith("https://checkout.stripe.com/")
      )
        return saved.url;
      if (saved.payment_status === "paid") {
        await confirm(prev.id, sid);
        return origin + "/?checkout=" + prev.id;
      }
    }
    const nonce = randomUUID();
    const reply = await call("checkout/sessions", {
      method: "POST",
      headers: {
        "Idempotency-Key": nonce,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: checkoutBody(sid, job, nonce),
    });
    if (
      reply.livemode !== live ||
      !checkId(reply.id) ||
      !reply.url?.startsWith("https://checkout.stripe.com/")
    )
      fail(502, "Stripe returned an unexpected checkout session.");
    await orders.save({ id: reply.id, sid, job, nonce, paid: 0 });
    return reply.url;
  }
  async function confirm(id, sid) {
    if (!checkId(id)) fail(400, "Invalid checkout.");
    const order = await orders.get(id);
    if (!order || order.sid !== sid)
      fail(403, "Checkout belongs to another session.");
    await ensure();
    const checkout = await call("checkout/sessions/" + id);
    checkPaid(checkout, order, live);
    const pi = await call(
      "payment_intents/" +
        checkout.payment_intent +
        "?expand%5B%5D=latest_charge",
    );
    const charge = pi.latest_charge;
    if (
      pi.livemode !== live ||
      pi.status !== "succeeded" ||
      !charge?.paid ||
      charge.refunded ||
      charge.amount_refunded ||
      charge.disputed ||
      !Number.isInteger(charge.created)
    )
      fail(409, "Charge is not eligible for access.");
    if (pi.id !== checkout.payment_intent)
      fail(409, "Unexpected payment intent.");
    await orders.activate(
      id,
      pi.id,
      (charge.created + 86400 * pass.days) * 1000,
    );
    return order.job;
  }
  async function webhook(raw, header) {
    const event = verifySignature(
      raw,
      header,
      live ? env.STRIPE_WEBHOOK_SECRET : env.AITUTOR_STRIPE_TEST_WEBHOOK_SECRET,
    );
    return verifiedEvent(event);
  }
  async function verifiedEvent(event) {
    if (event.livemode !== live) fail(400, "Unexpected Stripe environment.");
    const x = event.data.object;
    if (
      [
        "checkout.session.completed",
        "checkout.session.async_payment_succeeded",
      ].includes(event.type) &&
      x.metadata?.product === pass.sku
    ) {
      const order = await orders.get(x.id);
      if (!order) fail(409, "Checkout order is pending.");
      if (order.paid === 0 && x.payment_status === "paid")
        await confirm(x.id, order.sid);
    }
    if (
      ["charge.refunded", "charge.dispute.created"].includes(event.type) &&
      typeof x.payment_intent === "string"
    )
      await orders.revoke(x.payment_intent);
  }
  return {
    ready,
    checkout,
    confirm,
    webhook,
    verifiedEvent,
    expiry: orders.expiry,
  };
}

// Called only after the existing app's Stripe SDK verifies the raw signature.
// Continue handling existing training plans and their refunds independently.
export async function applyJobPassEvent(
  event,
  env = process.env,
  transport = {},
) {
  if (env.CAREER_LIVE_PAYMENTS !== "enabled" || !event.livemode) return;
  if (
    !["charge.refunded", "charge.dispute.created"].includes(event.type) &&
    !(
      [
        "checkout.session.completed",
        "checkout.session.async_payment_succeeded",
      ].includes(event.type) && event.data.object.metadata?.product === pass.sku
    )
  )
    return;
  const billing = createPassClient({ ...transport, origin: liveOrigin, env });
  await billing.verifiedEvent(event);
}
