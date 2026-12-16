import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fail, digest } from "./jobs.mjs";
const exec = promisify(execFile);
import {
  createPassClient,
  allowedAccount,
  sandboxId,
} from "../../apps/web/lib/job-search-pass.mjs";
export {
  pass,
  prices,
  params,
  verifySignature,
  checkPaid,
} from "../../apps/web/lib/job-search-pass.mjs";
const prefix = "aitutor-preview";
function cliKey(sandbox) {
  try {
    const toml = readFileSync(
      homedir() + "/.config/stripe/config.toml",
      "utf8",
    );
    const profile = sandbox
      ? /^\[['"]?aitutor-pass-sandbox['"]?\]\s*$/m
      : /^\[['"]?aitutor-preview['"]?\]\s*$/m;
    const section = toml.split(profile)[1]?.split(/^\[/m)[0] || "";
    const field = (k) =>
      section.match(
        new RegExp("^" + k + '\\s*=\\s*["\\x27]([^"\\x27]+)', "m"),
      )?.[1];
    if (
      sandbox
        ? digest(field("account_id") || "") === sandboxId
        : allowedAccount(field("account_id"))
    )
      return field("test_mode_api_key");
  } catch {}
}
let pairing = null;
export async function startPairing() {
  if (pairing && pairing.expires > Date.now()) return pairing;
  const raw = (
    await exec(
      "stripe",
      [
        "login",
        "-p",
        prefix,
        "--device-name",
        "My AI Skill Tutor preview",
        "--non-interactive",
      ],
      { timeout: 16000 },
    )
  ).stdout;
  const { browser_url, verification_code, next_step } = JSON.parse(raw);
  const link = new URL(browser_url);
  const poll = next_step.match(
    /--complete '(https:\/\/dashboard\.stripe\.com\/stripecli\/auth\/[^']+)'/,
  );
  if (link.origin !== "https://dashboard.stripe.com" || !poll)
    fail(502, "Start the My AI Skill Tutor CLI login manually.");
  const current = {
    url: link.href,
    code: verification_code,
    expires: Date.now() + 105000,
  };
  pairing = current;
  exec("stripe", ["login", "-p", prefix, "--complete", poll[1]], {
    timeout: 145000,
  })
    .catch(() => {})
    .finally(() => {
      if (current === pairing) pairing = null;
    });
  return current;
}

function localOrders(db) {
  return {
    previous: (sid, job) =>
      db
        .prepare(
          "SELECT * FROM orders WHERE sid=? AND job=? AND paid=0 ORDER BY rowid DESC LIMIT 1",
        )
        .get(sid, job),
    save: ({ id, sid, job, nonce }) =>
      db
        .prepare("INSERT INTO orders(id,sid,job,nonce,paid) VALUES (?,?,?,?,0)")
        .run(id, sid, job, nonce),
    get: (id) => db.prepare("SELECT * FROM orders WHERE id=?").get(id),
    activate: (id, intent, expires) =>
      db
        .prepare(
          "UPDATE orders SET paid=1,expires=?,intent=? WHERE id=? AND paid=0",
        )
        .run(expires, intent, id),
    revoke: (intent) =>
      db
        .prepare("UPDATE orders SET paid=-1,expires=0 WHERE intent=?")
        .run(intent),
    expiry: (sid) =>
      db
        .prepare(
          "SELECT max(expires) as expiry FROM orders WHERE paid=1 AND sid=? AND expires>?",
        )
        .get(sid, Date.now()).expiry,
  };
}
export function stripeClient({ db, ...options }) {
  return createPassClient({ ...options, cliKey, local: localOrders(db) });
}
