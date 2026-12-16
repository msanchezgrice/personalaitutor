import { createPublicKey, verify, randomBytes } from "node:crypto";
import { digest, fail } from "./jobs.mjs";
const uid = () => randomBytes(32).toString("hex");
export function accounts({ env, db, origin }) {
  const pk = env.CAREER_CLERK_PUBLISHABLE_KEY,
    secret = env.CAREER_CLERK_SECRET_KEY;
  const dev = origin.startsWith("http://127.0.0.1:");
  const host = Buffer.from((pk || "").split("_")[2] || "", "base64")
    .toString()
    .replace(/\$$/, "");
  const valid = dev
    ? /^pk_test_/.test(pk) &&
      /^sk_test_/.test(secret) &&
      /^[a-z0-9-]+\.clerk\.accounts\.dev$/.test(host)
    : origin === "https://www.myaiskilltutor.com" &&
      /^pk_live_/.test(pk) &&
      /^sk_live_/.test(secret) &&
      host === "clerk.myaiskilltutor.com";
  const issuer = "https://" + host;
  db.exec(
    "CREATE TABLE IF NOT EXISTS identities(cookie TEXT PRIMARY KEY,principal TEXT NOT NULL,session TEXT NOT NULL,validUntil INTEGER NOT NULL,checked INTEGER NOT NULL);",
  );
  db.prepare("DELETE FROM identities WHERE validUntil<=?").run(Date.now());
  let keys;
  async function session(id, method = "GET") {
    if (!valid || !/^sess_[a-zA-Z0-9]+$/.test(id)) fail(403, "Sign in again.");
    const r = await fetch(
      "https://api.clerk.com/v1/sessions/" +
        id +
        (method === "POST" ? "/revoke" : ""),
      {
        method,
        headers: { Authorization: "Bearer " + secret },
        signal: AbortSignal.timeout(18000),
      },
    );
    if (r.status === 404) return null;
    if (!r.ok) fail(503, "Sign-in is temporarily unavailable. Please retry.");
    return r.json();
  }
  const person = (id) => digest("clerk|" + issuer + "|" + id);
  async function authenticate(token) {
    if (!valid) fail(503, "Account sign-in is not configured for this review.");
    const parts = String(token || "").split(".");
    if (parts.length !== 3 || token.length > 12000) fail(401, "Sign in again.");
    const [h, b, sig] = parts;
    const decode = (t) => JSON.parse(Buffer.from(t, "base64url").toString());
    const header = decode(h),
      d = decode(b),
      now = Math.floor(Date.now() / 1000);
    const devSession =
      dev && valid && env.CAREER_QA_SESSIONS === "1" && d.azp === undefined;
    if (
      header.alg !== "RS256" ||
      d.iss !== issuer ||
      (!devSession && d.azp !== origin) ||
      !Number.isInteger(d.exp) ||
      d.exp <= now ||
      !Number.isInteger(d.nbf) ||
      d.nbf > now + 5 ||
      d.sts === "pending" ||
      !/^user_[a-z0-9]+$/i.test(d.sub)
    )
      fail(401, "Refresh your sign-in and try again.");
    if (!keys?.some((k) => k.kid === header.kid))
      keys = (
        await (
          await fetch(issuer + "/.well-known/jwks.json", {
            signal: AbortSignal.timeout(18000),
          })
        ).json()
      ).keys;
    const key = keys?.find((k) => k.kid === header.kid && k.kty === "RSA");
    if (
      !key ||
      !verify(
        "RSA-SHA256",
        Buffer.from(h + "." + b),
        createPublicKey({ key, format: "jwk" }),
        Buffer.from(sig, "base64url"),
      )
    )
      fail(401, "Invalid account token.");
    const record = await session(d.sid);
    if (devSession) {
      const resp = await fetch("https://api.clerk.com/v1/users/" + d.sub, {
        headers: { Authorization: "Bearer " + secret },
        signal: AbortSignal.timeout(18000),
      });
      const fixture = await resp.json();
      if (
        !resp.ok ||
        fixture.private_metadata?.isolated_pass_review !== true ||
        !fixture.external_id?.startsWith("aitutor-pass-review-1215-")
      )
        fail(401, "Unsupported test identity.");
    }
    if (
      !record ||
      record.user_id !== d.sub ||
      record.status !== "active" ||
      record.expire_at <= Date.now()
    )
      fail(401, "This sign-in has ended.");
    return {
      principal: person(d.sub),
      session: d.sid,
      until: Math.min(record.expire_at, Date.now() + 7 * 86400000),
    };
  }
  const find = (hash) =>
    db.prepare("SELECT * FROM identities WHERE cookie=?").get(hash);
  return {
    valid,
    issuer,
    pk,
    async resolve(hash, strict = false) {
      const acc = find(hash);
      if (!acc) return null;
      if (
        strict ||
        Date.now() - acc.checked > 60000 ||
        acc.validUntil <= Date.now()
      ) {
        const current = await session(acc.session);
        if (
          !current ||
          acc.validUntil <= Date.now() ||
          person(current.user_id) !== acc.principal ||
          current.status !== "active"
        ) {
          db.prepare("DELETE FROM identities WHERE cookie=?").run(hash);
          return null;
        }
        db.prepare("UPDATE identities SET checked=? WHERE cookie=?").run(
          Date.now(),
          hash,
        );
      }
      return acc.principal;
    },
    async attach(hash, token) {
      const acc = await authenticate(token);
      const cookie = uid(),
        sid = acc.principal;
      db.exec("BEGIN IMMEDIATE");
      try {
        if (!find(hash)) {
          db.prepare(
            "INSERT OR REPLACE INTO matches SELECT ?,id,job,checked FROM matches WHERE sid=?",
          ).run(sid, hash);
          if (!db.prepare("SELECT 1 FROM drafts WHERE sid=?").get(sid)) {
            db.prepare(
              "INSERT OR IGNORE INTO drafts SELECT ?,job,record,created FROM drafts WHERE sid=? ORDER BY created LIMIT 1",
            ).run(sid, hash);
            db.prepare("DELETE FROM drafts WHERE sid=?").run(hash);
          }
          db.prepare("DELETE FROM matches WHERE sid=?").run(hash);
        }
        db.prepare("DELETE FROM identities WHERE cookie=?").run(hash);
        db.prepare("INSERT INTO identities VALUES (?,?,?,?,?)").run(
          digest(cookie),
          sid,
          acc.session,
          acc.until,
          Date.now(),
        );
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
      return cookie;
    },
    async logout(hash) {
      const acc = find(hash);
      db.prepare("DELETE FROM identities WHERE cookie=?").run(hash);
      if (acc) await session(acc.session, "POST").catch(() => {});
      return uid();
    },
  };
}
