import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  stripeClient,
  params,
  verifySignature,
  checkPaid,
  pass,
  prices,
} from "../stripe.mjs";
import { api, store } from "../server.mjs";
import { normalize, locate, safeLink } from "../jobs.mjs";
import {
  compose,
  eligibilityLine,
  facts,
  letterIssue,
  matchRole,
  sharedTaskPrompt,
} from "../writer.mjs";
const a = "a".repeat(64),
  b = "b".repeat(64),
  origin = "http://127.0.0.1:47831";
const job = {
  id: "x",
  title: "Pharmacy Technician",
  company: "Employer",
  desc: "Customer service",
  checked: Date.now(),
};
const jobs = [job, { ...job, id: "y" }, { ...job, id: "z" }];
const profile = { role: "Cashier", items: ["Counted change at checkout"] };
const order = { id: "cs_test_session", sid: a, nonce: "abc", job: "y" };
const paid = {
  id: order.id,
  mode: "payment",
  metadata: { draft: "y", product: pass.sku, attempt: "abc" },
  client_reference_id: a,
  livemode: false,
  status: "complete",
  payment_status: "paid",
  amount_total: 1900,
  currency: "usd",
  payment_intent: "pi_123",
};
const signed = (t, s, x) =>
  "t=" +
  t +
  ",v1=" +
  createHmac("sha256", s)
    .update(t + "." + x)
    .digest("hex");
test("Stripe price, account and ownership checks", () => {
  assert.equal(
    params(origin, a, "y", "abc").get("line_items[0][price_data][unit_amount]"),
    "1900",
  );
  assert(checkPaid(paid, order));
  for (const changes of [
    { livemode: true },
    { id: "other" },
    { client_reference_id: b },
    { amount_total: 1901 },
    { metadata: {} },
    { currency: "eur" },
    { payment_status: "unpaid" },
    { mode: "subscription" },
    { status: "expired" },
  ])
    assert.throws(() => checkPaid({ ...paid, ...changes }, order));
});
test("test key and account isolation", async () => {
  for (const bad of ["sk_live_fake", "sk_test_notOurAccount"]) {
    let calls = 0;
    const client = stripeClient({
      origin,
      db: store(),
      env: { AITUTOR_STRIPE_TEST_KEY: bad },
      request: async () => {
        calls++;
        return Response.json({ id: "acct_other" });
      },
    });
    assert.equal(await client.ready(), false);
    assert.equal(calls, bad.includes("live") ? 0 : 1);
  }
});
test("signed test webhook rejects tampering and old timestamps", () => {
  const t = Math.floor(Date.now() / 1000),
    x = '{"livemode":false}',
    s = "unit-test",
    sig = signed(t, s, x);
  assert.deepEqual(verifySignature(x, sig, s), JSON.parse(x));
  assert.throws(() => verifySignature(x + " ", sig, s));
  assert.throws(() => verifySignature(x, signed(t - 301, s, x), s));
});
test("server enforces one free job, saved access, idempotent paid return, refund and expiry (synthetic Stripe transport)", async () => {
  const db = store(),
    secret = "test-hook";
  let mock = { ...paid, status: "open", payment_status: "unpaid" },
    created = Math.floor(Date.now() / 1000);
  const billing = stripeClient({
    db,
    origin,
    verifyAccount: (id) => id === "acct_fixture",
    env: {
      AITUTOR_STRIPE_TEST_KEY: "sk_test_not_real",
      AITUTOR_STRIPE_TEST_WEBHOOK_SECRET: secret,
    },
    request: async (url, opts) => {
      if (url.endsWith("/account"))
        return Response.json({ id: "acct_fixture" });
      if (url.endsWith("/checkout/sessions")) {
        assert.equal(opts.body.get("metadata[draft]"), "y");
        assert.equal(opts.body.get("mode"), "payment");
        mock.metadata = {
          ...mock.metadata,
          attempt: opts.body.get("metadata[attempt]"),
        };
        mock.url = "https://checkout.stripe.com/example";
        return Response.json(mock);
      }
      if (url.includes("/payment_intents/"))
        return Response.json({
          livemode: false,
          status: "succeeded",
          id: "pi_123",
          latest_charge: {
            created,
            paid: true,
            refunded: false,
            amount_refunded: 0,
          },
        });
      if (url.endsWith("/cs_test_session")) return Response.json(mock);
      throw Error("unexpected request");
    },
  });
  let calls = 0;
  const dispatch = api({
    db,
    billing,
    search: async () => ({ jobs }),
    verify: async (j) => j,
    writer: async () => ({ model: "test", n: ++calls }),
  });
  const draft = (id) => dispatch(a, "draft", { id, profile });
  await dispatch(a, "jobs", { title: "test" });
  await assert.rejects(dispatch(b, "draft", { id: "x", profile }), /Search/);
  await assert.rejects(dispatch(a, "checkout", { id: "x" }));
  await draft("x");
  await draft("x");
  assert.equal(calls, 1);
  assert((await draft("y")).gate);
  await assert.rejects(
    dispatch(a, "save", { id: "y", resume: "x", letter: "y" }),
  );
  const payment = await dispatch(a, "checkout", { id: "y" });
  assert.equal(payment.url, mock.url);
  assert.deepEqual(await dispatch(a, "checkout", { id: "y" }), payment);
  await assert.rejects(dispatch(a, "confirm", { checkout: mock.id }));
  assert((await draft("y")).gate);
  mock.status = "complete";
  mock.payment_status = "paid";
  await assert.rejects(dispatch(b, "confirm", { checkout: mock.id }));
  const result = await dispatch(a, "confirm", { checkout: mock.id });
  assert.equal(result.expiry, (created + 86400 * 30) * 1000);
  assert.equal((await draft("y")).draft.n, 2);
  const event = async (type, obj) => {
    let raw = JSON.stringify({ livemode: false, type, data: { object: obj } });
    await billing.webhook(
      raw,
      signed(Math.floor(Date.now() / 1000), secret, raw),
    );
  };
  await event("checkout.session.completed", mock);
  assert.equal((await dispatch(a, "status", {})).expiry, result.expiry);
  db.prepare("UPDATE orders SET expires=0").run();
  assert((await draft("z")).gate);
  db.prepare("UPDATE orders SET expires=?").run(result.expiry);
  await event("charge.refunded", { payment_intent: mock.payment_intent });
  assert((await draft("z")).gate);
  assert.equal((await draft("x")).draft.n, 1);
  assert.equal((await draft("y")).draft.n, 2);
  db.close();
});
test("simultaneous requests cannot use the first draft twice and model failures consume no entitlement", async () => {
  const db = store();
  let fail = true;
  const run = api({
    db,
    search: async () => ({ jobs }),
    verify: async (j) => j,
    billing: { ready: () => false },
    writer: async () => {
      if (fail) throw Error("test");
      return {};
    },
  });
  await run(a, "jobs", {});
  await assert.rejects(run(a, "draft", { id: "x", profile }));
  assert.equal((await run(a, "status", {})).drafts.length, 0);
  fail = false;
  let r = await Promise.allSettled(
    ["x", "y"].map((id) => run(a, "draft", { id, profile })),
  );
  assert.equal(r.filter((x) => x.status === "fulfilled").length, 1);
  db.close();
});
test("role and location safeguards", () => {
  assert.equal(locate("00501").abbr, "NY");
  assert.throws(() => locate("Springfield"));
  assert.throws(() => locate("09001"));
  assert.equal(safeLink("javascript:test"), null);
  assert.equal(safeLink("https://localhost/x"), null);
  assert.equal(
    normalize(
      {
        job_title: "Accountant",
        _id: "abc",
        company_name: "Demo",
        description: "test",
        locations: [{ country: "Canada" }],
        application_link: "https://example.com/jobs/1",
      },
      locate(""),
      25,
      ["Accountant"],
    ),
    null,
  );
  assert.throws(() =>
    facts({ role: "Manager", items: ["contact me@example.org"] }),
  );
});

test("unsupported claims get two revisions, then fail without a usable draft", async () => {
  const source = {
    role: "Material handler",
    items: ["I completed a forklift checklist each day."],
  };
  const model = {
    bullets: [{ fact: 1, line: "Completed a daily forklift checklist." }],
    opening: "I am writing to apply for the Pharmacy Technician position at Employer. I would like to work directly with customers.",
    connection: "I operated a forklift. I completed a daily checklist and would bring the same care in reviewing details to a position where customers rely on accurate information.",
    closing: "I would welcome the opportunity to discuss this role.",
    sourceIds: [1],
  };
  const apiReply = (output) =>
    Response.json({
      model: "stub",
      status: "completed",
      output: [
        { content: [{ type: "output_text", text: JSON.stringify(output) }] },
      ],
    });
  let calls = 0;
  const request = async (url, options) => {
    calls++;
    const payload = JSON.parse(options.body);
    assert.equal(payload.store, false);
    return apiReply(
      payload.text.format.name === "verify_applicant_claims"
        ? { supported: false, edits: "Operation was not confirmed." }
        : model,
    );
  };
  await assert.rejects(
    compose(job, source, { request, key: "fixture" }),
    /couldn’t match/,
  );
  assert.equal(calls, 9);
});
test("application prose comes from the writer and is checked by another model", async () => {
  const work = {
    role: "Material handler",
    items: ["I completed a forklift checklist each day."],
  };
  let models = [];
  const request = async (_url, o) => {
    const payload = JSON.parse(o.body);
    models.push(payload.model);
    const x =
      payload.text.format.name === "verify_applicant_claims"
        ? { supported: true }
        : {
            bullets: [
              { fact: 1, line: "Completed a daily forklift checklist." },
            ],
            sourceIds: [1],
            opening: "I am writing to apply for the Pharmacy Technician position at Employer. I would like to help customers get the support they need.",
            connection: "I completed a forklift checklist each day. I would bring the same care in reviewing details to a position where customers rely on accurate information.",
            closing: "I would welcome the opportunity to discuss this work.",
          };
    return Response.json({
      model: payload.model,
      status: "completed",
      output: [{ content: [{ type: "output_text", text: JSON.stringify(x) }] }],
    });
  };
  const r = await compose(job, work, { key: "test", request });
  assert.equal(r.opening, "I am writing to apply for the Pharmacy Technician position at Employer. I would like to help customers get the support they need.");
  assert.equal(models.length, 3);
  assert.equal(r.editedBy, models[1]);
  assert.notEqual(models[0], models[1]);
});
test("checkout requests card support in USD and cannot enable live on a loopback host", async () => {
  const body = params(origin, a, "y", "nonce");
  assert.equal(body.get("allowed_payment_method_types[0]"), "card");
  assert(!body.has("payment_method_types[0]"));
  const c = stripeClient({
    db: store(),
    origin,
    env: {
      CAREER_LIVE_PAYMENTS: "enabled",
      AITUTOR_STRIPE_TEST_KEY: "sk_live_fake",
    },
    request: () => {
      throw Error("Unexpected network");
    },
  });
  assert.equal(await c.ready(), false);
});
test("invalid uploads and untrusted identity are rejected", async () => {
  const { readResume } = await import("../resume.mjs");
  await assert.rejects(readResume({ format: "docx", content: "aGVsbG8=" }));
  assert.equal(
    (
      await readResume({
        format: "txt",
        content: Buffer.from("Warehouse associate").toString("base64"),
      })
    ).text,
    "Warehouse associate",
  );
  const { accounts } = await import("../accounts.mjs");
  const ids = accounts({
    env: {
      CAREER_CLERK_PUBLISHABLE_KEY: "pk_test_ZXhhbXBsZS5jb20k",
      CAREER_CLERK_SECRET_KEY: "sk_test_fixture",
    },
    db: store(),
    origin,
  });
  assert.equal(ids.valid, false);
  assert.equal(await ids.resolve("unknown"), null);
  await assert.rejects(ids.attach("unknown", "forged"));
});
test("production checkout pins the active price and origin, excluding personal data (no network)", async () => {
  const db = store(),
    origin = "https://www.myaiskilltutor.com";
  const { applyJobPassEvent } = await import(
    "../../../apps/web/lib/job-search-pass.mjs"
  );
  const calls = [];
  const env = {
    CAREER_LIVE_PAYMENTS: "enabled",
    STRIPE_SECRET_KEY: "sk_live_fixture",
    SUPABASE_URL: "https://fixture.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "fixture",
  };
  let row;
  const created = Math.floor(Date.now() / 1000);
  const event = {
    livemode: true,
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_live_fixture",
        metadata: { product: pass.sku },
        payment_status: "paid",
      },
    },
  };
  const transport = {
    storageRequest: async (url, options) => {
      const u = new URL(url);
      assert.equal(u.hostname, "fixture.invalid");
      assert.equal(u.pathname, "/rest/v1/job_search_orders");
      assert.equal(options.headers.Authorization, "Bearer fixture");
      if (options.method === "POST") row = JSON.parse(options.body);
      else if (
        !row ||
        Array.from(u.searchParams).some(
          ([k, v]) => v.startsWith("eq.") && String(row[k]) !== v.slice(3),
        )
      )
        return Response.json([]);
      if (options.method === "PATCH")
        Object.assign(row, JSON.parse(options.body));
      return Response.json([row]);
    },
    verifyAccount: (id) => id === "fixture",
    request: async (url, options) => {
      calls.push(url);
      if (url.endsWith("/account")) return Response.json({ id: "fixture" });
      if (url.endsWith("/cs_live_fixture"))
        return Response.json({
          ...paid,
          livemode: true,
          id: row.id,
          client_reference_id: row.sid,
          metadata: { attempt: row.nonce, draft: row.job, product: pass.sku },
          payment_intent: "pi_fixture",
        });
      if (url.includes("/payment_intents/pi_fixture?"))
        return Response.json({
          livemode: true,
          id: "pi_fixture",
          status: "succeeded",
          latest_charge: {
            paid: true,
            created,
            disputed: false,
            refunded: false,
            amount_refunded: 0,
          },
        });
      assert.equal(url, "https://api.stripe.com/v1/checkout/sessions");
      const p = options.body;
      assert.equal(p.get("line_items[0][price]"), prices.live);
      assert.notEqual(prices.live, prices.sandbox);
      assert.equal(p.get("mode"), "payment");
      assert.equal(
        p.get("success_url"),
        origin + "/?checkout={CHECKOUT_SESSION_ID}",
      );
      assert.equal(p.get("cancel_url"), origin + "/?cancelled=1");
      assert.equal(p.get("metadata[product]"), pass.sku);
      assert(
        !/price_data|customer_email|fixture@|resume/i.test(
          decodeURIComponent(String(p)),
        ),
      );
      return Response.json({
        url: "https://checkout.stripe.com/example",
        id: "cs_live_fixture",
        livemode: true,
      });
    },
  };
  const client = stripeClient({ origin, env, db, ...transport });
  assert.equal(
    await client.checkout(a, "b".repeat(32)),
    "https://checkout.stripe.com/example",
  );
  assert.equal(calls.length, 2);
  assert.equal(row.paid, 0);
  await applyJobPassEvent(
    event,
    { ...env, CAREER_LIVE_PAYMENTS: "" },
    transport,
  );
  await applyJobPassEvent({ ...event, livemode: false }, env, transport);
  assert.equal(row.paid, 0);
  await applyJobPassEvent(event, env, transport);
  assert.equal(await client.expiry(a), (created + 30 * 86400) * 1000);
  assert.equal(await client.expiry(b), null);
  await assert.rejects(client.confirm(row.id, b), /another session/);
  await assert.rejects(client.checkout(a, row.job), /active/);
  await applyJobPassEvent(
    {
      ...event,
      type: "charge.dispute.created",
      data: { object: { payment_intent: "pi_fixture" } },
    },
    env,
    transport,
  );
  await applyJobPassEvent(event, env, transport);
  assert.equal(row.paid, -1);
  assert.equal(await client.expiry(a), null);
  await assert.rejects(
    client.confirm("cs_test_fixture", a),
    /Invalid checkout/,
  );
  db.close();
});

test("an application never closes with an employer question or repeats the supplied greeting", () => {
  const d = {
    opening: "The work fits my experience in receiving.",
    connection: "I scanned shipments.",
    closing: "I would welcome the opportunity to discuss this work.",
  };
  assert.equal(letterIssue(d), "");
  for (const closing of [
    "How do you share count differences?",
    "Sincerely,",
    "Thank you for considering me.",
    "Discuss this?",
  ])
    assert.ok(letterIssue({ ...d, closing }));
  assert.ok(letterIssue({ ...d, opening: "Dear Q2 hiring team," }));
});

test("an optional story is only a supplied fact, never a question or a placeholder", () => {
  const input = {
    role: "Warehouse associate",
    items: ["I kept inventory records."],
  };
  assert.equal(facts(input).accomplishment, undefined);
  assert.equal(
    facts({ ...input, accomplishment: "An unrelated example" }).accomplishment,
    undefined,
  );
  assert.equal(
    facts({ ...input, accomplishment: input.items[0] }).accomplishment,
    input.items[0],
  );
});

test("a draft retries if the selected achievement is missing from a résumé bullet", async () => {
  const actor = {
    role: "Coordinator",
    items: ["I kept records.", "I added a lookup field to the register."],
    accomplishment: "I added a lookup field to the register.",
  };
  let drafts = 0,
    checks = 0;
  const request = async (url, o) => {
    const payload = JSON.parse(o.body),
      data = JSON.parse(payload.input),
      action = payload.text.format.name;
    if(action==="edit_cover_letter") {
       assert(data.candidate.facts.some(f=>f.id===2&&f.text===actor.accomplishment));
    } else assert.equal(data.candidate.accomplishmentFactId, 2);
    if (action === "tailored_application") drafts++;
    if (action === "verify_applicant_claims") checks++;
    const out =
      action === "verify_applicant_claims"
        ? { supported: true }
        : {
            opening: "I am writing to apply for the Pharmacy Technician position at Employer. I would like to help customers get the support they need.",
            connection: "I kept records and added a lookup field to the register. In this role I would bring the same attention to the information customers need.",
            closing: "I would welcome the chance to discuss the position.",
            sourceIds: [2],
            bullets: [
              {
                fact: drafts === 1 ? 1 : 2,
                line: drafts === 1 ? "Kept records." : "Added a lookup field.",
              },
            ],
          };
    return Response.json({
      status: "completed",
      model: payload.model,
      output: [
        { content: [{ type: "output_text", text: JSON.stringify(out) }] },
      ],
    });
  };
  const draft = await compose(job, actor, { key: "fixture", request });
  assert.equal(draft.bullets[0].fact, 2);
  assert.equal(drafts, 2);
  assert.equal(checks, 1);
});

test("office preference is optional, keeps prior task indices, and PM rationales use selected tasks", async () => {
  const engine = (await import("../web/engine.js")).default(
    (await import("../jobs.mjs")).data("map"),
  );
  const worker = engine.form("warehouse", "Warehouse worker"),
    pm = engine.form("product", "Product Manager");
  const routes = (role, office, picks) =>
    engine.routes(role, 0, "", "", "", picks, "", 3, office);
  assert.equal(worker.tasks[0], "Scanned items");
  assert.equal(routes(worker, true, [4, 5])[0].name, "Office Assistant");
  assert.equal(routes(worker, true, [])[0].why, "");
  assert.equal(
    routes(worker, false, [4, 5]).some(
      (r) => r.name === "Inventory Control Specialist",
    ),
    true,
  );
  const options = routes(pm, false, [1, 2, 3]);
  assert(options.some((r) => r.name === "Senior Product Manager"));
  assert(!options.some((r) => /interview/i.test(r.why)));
});

test("a second interview question is never shown as an employer requirement", async () => {
  const request = async () =>
    Response.json({
      status: "completed",
      output: [
        {
          content: [
            {
              type: "output_text",
              text: JSON.stringify({
                requirement: "Organize files",
                source: 1,
                relevant: "You maintained records.",
                unknown: "When did you fix an error?",
                question: "How did you help a coworker find a record?",
                example: "Include the exact part numbers.",
              }),
            },
          ],
        },
      ],
    });
  const profile = facts({
    role: "Warehouse assistant",
    items: ["I maintained records."],
  });
  for (const [desc, expect] of [
    ["Maintain records.", ""],
    ["Requires a valid driver's license.", "valid driver's license"],
    [
      "Minimum 8 years of related experience or equivalent experience required.",
      "Minimum 8 years of related experience or equivalent experience",
    ],
  ]) {
    const result = await matchRole({ ...job, desc }, profile, {
      key: "test",
      model: "fixture",
      request,
    });
    assert.equal(result.unknown, expect);
    assert(!result.example.includes("exact part numbers"));
  }
});

test("Keep the listing's minimum and equivalent experience paths together through handoff", () => {
  const line =
    "Minimum 8 years of related experience with a Bachelor's degree, or 6 years with a Master's degree, or a PhD with 3 years experience, or equivalent experience";
  assert.equal(
    eligibilityLine("Description. " + line + ". Travel required."),
    line,
  );
  assert.equal(
    eligibilityLine("A valid driver's license is required."),
    "valid driver's license",
  );
  assert.equal(eligibilityLine("Record each part number."), "");
});

test("the question follows the shared duty, not the employer or sample role", async () => {
  const parts = { desc: "Order parts and file paperwork." };
  const pay = { desc: "Prioritize options for consumer payments." };
  const records = { items: ["I looked up part numbers for my team."] };
  const store = { items: ["I analyzed data on checkout."] };
  assert.match(sharedTaskPrompt(parts, records).question, /part number/);
  assert.match(sharedTaskPrompt(pay, store).question, /checkout/);
  assert.equal(sharedTaskPrompt(pay, records), undefined);
  assert.equal(sharedTaskPrompt(parts, store), undefined);
});

test("scope check rejects borrowing tenure for another duty and keeps separate résumé evidence", async () => {
  const launch = "For four years, I led launches.";
  const profile = {
    role: "Product manager",
    items: [launch, "I managed checkout."],
    accomplishment: "I managed checkout.",
  };
  let attempts = 0;
  const request = async (url, options) => {
    const payload = JSON.parse(options.body);
    const action = payload.text.format.name;
    const data = JSON.parse(payload.input);
    assert.match(payload.instructions, /one fact alone/);
    const isCheck = action === "verify_applicant_claims";
    if (action === "edit_cover_letter" && attempts === 2)
      assert.equal(data.revisionNote, "The four years only apply to launches.");
    if (action === "tailored_application") attempts++;
    const out = isCheck
      ? {
          supported: data.draft.connection.startsWith(launch),
          edits: "The four years only apply to launches.",
          issue: "scope",
        }
      : {
          opening: "I am writing to apply for the Pharmacy Technician position at Employer. I would like to help customers get the support they need.",
          connection: (attempts === 1 ? "For four years, I managed checkout." : launch) + " I managed checkout for the store. I would bring that experience to helping customers complete their purchases and resolve their questions.",
          closing: "I would welcome a conversation about the position.",
          sourceIds: [1, 2],
          bullets: [
            { fact: 1, line: "Led launches for four years." },
            { fact: 2, line: "Managed checkout." },
          ],
          keepBulletNumbers: [1, 2],
        };
    return Response.json({
      status: "completed",
      model: payload.model,
      output: [
        { content: [{ type: "output_text", text: JSON.stringify(out) }] },
      ],
    });
  };
  const draft = await compose(job, profile, { key: "fixture", request });
  assert.equal(attempts, 2);
  assert.ok(draft.connection.startsWith(launch));
  assert.deepEqual(
    draft.bullets.map((b) => b.fact),
    [1, 2],
  );
});
