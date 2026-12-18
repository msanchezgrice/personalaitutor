import {importPosting} from "./import-posting.mjs"
import {watchDevice} from "./watch.mjs"
import {compareJobs,routeCriteria} from "./matching.mjs";
import {checkFitBatch} from "./writer.mjs";
import { readFileSync, mkdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { homedir } from "node:os";
import { randomBytes } from "node:crypto";
import { parseEnv } from "node:util";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { gzipSync } from "node:zlib";
import {
  makeSearch,
  pastedJob,verifyJob,
  summarize,
  digest,
  clean,
  fail,
  locate,data,marketFor,benchmarkFor,
} from "./jobs.mjs";
import { accounts } from "./accounts.mjs";
import { readResume } from "./resume.mjs";
import { compose, facts, matchRole } from "./writer.mjs";
import { stripeClient, startPairing } from "./stripe.mjs";
const home = dirname(fileURLToPath(import.meta.url));
const read = (file) => readFileSync(resolve(home, file), "utf8");
export function store(path = ":memory:") {
  const db = new DatabaseSync(path);
  db.exec(
    "PRAGMA busy_timeout=2000;CREATE TABLE IF NOT EXISTS matches(sid TEXT,id TEXT, job TEXT,checked INTEGER, PRIMARY KEY(sid,id));CREATE TABLE IF NOT EXISTS drafts(sid TEXT,job TEXT,record TEXT,created INTEGER,PRIMARY KEY(sid,job));CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,sid TEXT,job TEXT,nonce TEXT,paid INTEGER,expires INTEGER,intent TEXT);CREATE TABLE IF NOT EXISTS events(sid TEXT,kind TEXT,created INTEGER);",
  );
  db.prepare("DELETE FROM matches WHERE checked<?").run(Date.now() - 86400000);
  return db;
}
export function api({
  db,
  search,
  writer,
  match,
  verify = verifyJob,
  billing,
  ai,
  allowPairing = false,
}) {
  const busy = new Set(),
    buckets = new Map();
  const paid =
    billing.expiry ||
    ((sid) =>
      db
        .prepare(
          "SELECT max(expires) as expiry FROM orders WHERE paid=1 AND sid=? AND expires>?",
        )
        .get(sid, Date.now()).expiry);
  const drafts = (sid) =>
    db
      .prepare("SELECT record FROM drafts WHERE sid=? ORDER BY created,rowid")
      .all(sid)
      .map((x) => JSON.parse(x.record));
  const stored = (sid, id) => {
    const row = db
      .prepare("SELECT * FROM matches WHERE sid=? AND id=?")
      .get(sid, id);
    if (!row) fail(404, "Search for this job again.");
    return JSON.parse(row.job);
  };
  const event = (sid, kind) =>
    db.prepare("INSERT INTO events VALUES(?,?,?)").run(sid, kind, Date.now());
  async function lock(sid, fn) {
    if (busy.has(sid))
      fail(409, "Please wait for the previous request to finish.");
    busy.add(sid);
    try {
      return await fn();
    } finally {
      busy.delete(sid);
    }
  }
  const rate = (key, n) => {
    const times = (buckets.get(key) || []).filter(
      (t) => Date.now() - t < 3600000,
    );
    if (times.length >= n)
      fail(429, "The private review limit has been reached. Try again later.");
    times.push(Date.now());
    buckets.set(key, times);
  };
  async function check(job) {
    if(job.pasted)return job;
    const current = await verify(job, search);
    if (!current || current.id !== job.id || current.desc !== job.desc)
      fail(
        409,
        "This listing changed or could not be confirmed. Refresh the search before continuing.",
      );
    return current;
  }
  return async (sid, action, args) => {
    const id = clean(args.id, 60);
    if (action === "status")
      return { expiry: await paid(sid), drafts: drafts(sid) };
    if(action==="extract"){
      rate("extract-"+sid,24)
      rate("extract",288)
      return importPosting(args.input,{ai})
    }
    if(action==="paste"){
      rate("paste-"+sid,24)
      const job=pastedJob(args)
      db.prepare("INSERT OR IGNORE INTO matches VALUES(?,?,?,?)").run(sid,job.id,JSON.stringify(job),Date.now())
      return {job:summarize(job)}
    }
    if (action === "read-resume") {
      rate("resume-" + sid, 12);
      return readResume(args);
    }
    if (action === "fit") {
      rate("fit", 80);
      rate("fit-" + sid, 24);
      const job = stored(sid, id);
      return { analysis: await match(job, facts(args.profile)) };
    }
    if (action === "stage")
      return lock(sid, async () => {
        const d = drafts(sid).find((x) => x.job.id === id);
        if (!d || !["started", "applied", "draft"].includes(args.stage))
          fail(400, "Select a saved job.");
        d.stage = args.stage;
        db.prepare("UPDATE drafts SET record=? WHERE sid=? AND job=?").run(
          JSON.stringify(d),
          sid,
          id,
        );
        return { draft: d };
      });
    if (action === "locate") {
      const place=locate(args.location);
      const market=await marketFor(args.code,place,data("map"));
      return {place:place.label,market,reference:benchmarkFor(market,args)};
    }
    if (action === "watch") {
      rate("watch-"+sid,24);
      return watchDevice(args,undefined,async (jobs,spec)=>{
        const {title,location,radius,transition}=spec
        const query={title,location,radius,transition,entry:true,page:1}
        const insert=db.prepare("INSERT OR REPLACE INTO matches VALUES(?,?,?,?)")
        for(const j of jobs)insert.run(sid,j.id,JSON.stringify({query,...j}),Date.now())
      })
    }
    if (action === "jobs") {
      rate("jobs", 150);
      const query = {
        transition:args.entry===true&&["bank","claims","health","logistics"].includes(args.transition)?args.transition:"",
        title: clean(args.title, 92),
        location: clean(args.location, 80),
        radius: Number(args.radius || 25),
        page: args.page || 1,
        entry: args.entry===true,
      };
      const prefs=args.criteria||{};
      const market=prefs.currentPay?null:await marketFor(prefs.code,locate(query.location),data("map"));
      const criteria={...prefs,...routeCriteria(query,prefs),market:benchmarkFor(market,prefs)};
      const result = await compareJobs(search,{...query,currentTitle:args.currentTitle,compare:args.compare===true,reverse:args.reverse===true,focused:args.focused===true,autoRelated:args.autoRelated===true,onlyTarget:args.onlyTarget===true,strictRadius:args.strictRadius===true,refresh:args.refresh===true},criteria, args.focused===true&&args.compare!==true&&!query.entry?undefined:(jobs,prefs)=>checkFitBatch(jobs,prefs,{key:process.env.OPENAI_API_KEY,model:"gpt-5.4-mini"}));
      const remember = db.prepare(
        "INSERT OR REPLACE INTO matches VALUES(?,?,?,?)",
      );
      for (const j of result.jobs)
        remember.run(sid, j.id, JSON.stringify({query,...j}), Date.now());
      event(sid, result.jobs.length ? "results" : "empty");
      return { ...result, jobs: result.jobs.map(summarize) };
    }
    if (action === "check") {
      const job = stored(sid, id);
      rate("verify", 75);
      const j = await check(job);
      event(sid, "employer_handoff");
      return { job: summarize(j) };
    }
    if (action === "draft")
      return lock(sid, async () => {
        const existing = drafts(sid),
          saved = existing.find((d) => d.job.id === id);
        if (saved && !args.revise) return { draft: saved };
        const job = stored(sid, id);
        if (!saved && existing.length && !(await paid(sid))) {
          event(sid, "second_draft_requested");
          return { gate: true, connected: await billing.ready() };
        }
        rate("ai", 30);
        rate(sid + "-ai", 10);
        const profile = facts(args.profile);
        const verified = await check(job);
        const result = await writer(verified, profile);
        const row = { job: summarize(verified), ...result };
        db.prepare(
          "INSERT INTO drafts(sid,job,record,created) VALUES(?,?,?,?) ON CONFLICT(sid,job) DO UPDATE SET record=excluded.record",
        ).run(sid, id, JSON.stringify(row), Date.now());
        event(sid, saved ? "redrafted" : "draft_ready");
        return { draft: row, created:!saved };
      });
    if (action === "save")
      return lock(sid, async () => {
        const d = drafts(sid).find((o) => o.job.id === id);
        if (!d) fail(404, "No saved draft for this opening.");
        const resume = String(args.resume || "")
            .trim()
            .slice(0, 2400),
          letter = String(args.letter || "")
            .trim()
            .slice(0, 3200);
        if (!resume || !letter)
          fail(
            400,
            "Keep at least one résumé line and the text of your cover letter.",
          );
        d.edit = { resume, letter };
        db.prepare("UPDATE drafts SET record=? WHERE sid=? AND job=?").run(
          JSON.stringify(d),
          sid,
          id,
        );
        return { draft: d };
      });
    if (action === "checkout")
      return lock(sid, async () => {
        const job = stored(sid, id),
          prior = drafts(sid);
        if (
          !prior.length ||
          prior.some((x) => x.job.id === id) ||
          (await paid(sid))
        )
          fail(409, "This draft does not require a new pass.");
        rate("checkout", 10);
        const confirmed=await check(job);
        if(!confirmed.pasted&&confirmed.availability&&confirmed.availability.status!=="open")fail(409,"We couldn’t verify this opening. Refresh the search or choose another job.");
        const url = await billing.checkout(sid, id);
        event(sid, "test_checkout_opened");
        return { url };
      });
    if (action === "confirm")
      return lock(sid, async () => {
        const job = await billing.confirm(clean(args.checkout, 188), sid);
        return { job, expiry: await paid(sid) };
      });
    if (action === "connect" && allowPairing) {
      rate("login", 4);
      return startPairing();
    }
    if (action === "payment-status")
      return { connected: await billing.ready() };
    fail(404, "Unknown action.");
  };
}
export function start() {
  process.umask(0o077);
  const path =
    process.env.AITUTOR_PREVIEW_ENV ||
    resolve(homedir(), "PersonalAITutor/.env");
  const conf = existsSync(path) ? parseEnv(readFileSync(path, "utf8")) : {};
  const env = { ...conf, ...process.env };
  process.env.OPENAI_API_KEY ||= env.OPENAI_API_KEY;
  const port = Number(env.AITUTOR_PREVIEW_PORT || 47833),
    host = "127.0.0.1:" + port,
    origin = "http://" + host;
  const dir = resolve(
    env.AITUTOR_PREVIEW_STATE ||
      resolve(homedir(), ".local/state/aitutor-career-preview"),
  );
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = store(resolve(dir, "review.sqlite")),
    billing = stripeClient({ db, origin, env });
  const identity = accounts({ env, db, origin });
  const dispatch = api({
    billing,
    db,
    ai:{key:env.OPENAI_API_KEY,model:"gpt-5.4-mini"},
    allowPairing: env.AITUTOR_PREVIEW_PAIR === "1",
    search: makeSearch({ token:env.JOB_SEARCH_TREG_TOKEN||env.TREG_TOKEN,dedicated:!!env.JOB_SEARCH_TREG_TOKEN,supplementToken:env.TREG_TOKEN,maxRecords:3000 }),
    match: (job, p) =>
      matchRole(job, p, { key: env.OPENAI_API_KEY, model: "gpt-5.4-mini" }),
    writer: (job, profile) =>
      compose(job, profile, {
        key: env.OPENAI_API_KEY,
        model: env.OPENAI_APPLICATION_MODEL || "gpt-5.4-mini",
      }),
  });
  const html =
    read("web/shell.html").replace(
      "/*JOB_CSS*/",
      read("web/coverage.css") +
        "\n" +
        read("web/look.css") +
        "\n" +
        read("web/app.css") +
        read("web/flow.css") + read("web/quick.css"),
    ) + '</script><script src="/app.js"></script></body></html>';
  const js =
    "'use strict';\n" +
    read("web/engine.js") +
    "\nconst DB=" +
    JSON.stringify({...JSON.parse(read("data/map.json")),atlas:JSON.parse(read("data/atlas.json"))}).replaceAll("<", "\\u003c") +
    ";\n" +
    ["intake", "application", "pdf", "flow", "quick", "events"]
      .map((n) => read("web/" + n + ".js"))
      .join("\n");
  const resources = {
    ...(identity.valid
      ? {
          "/account": [
            gzipSync(
              read("web/account.html")
                .replace("__PK__", () => identity.pk)
                .replace("__ISSUER__", identity.issuer)
                .replace(
                  "/*JOB_CSS*/",
                  () =>
                    read("web/shell.html")
                      .split("<style>")[1]
                      .split("</style>")[0] +
                    read("web/coverage.css") +
                    read("web/look.css") +
                    read("web/app.css"),
                ),
            ),
            "text/html",
          ],
        }
      : {}),
    "/": [gzipSync(html), "text/html"],
    "/apply": [gzipSync(html), "text/html"],
    "/app.js": [gzipSync(js), "text/javascript"],
  };
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; connect-src 'self'; img-src 'self' data:; font-src 'self' data:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none';base-uri 'none'",
    );
    const send = (s, b) => {
      res.writeHead(s, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(b));
    };
    try {
      if (req.headers.host !== host) return send(403, {});
      const path = new URL(req.url, origin).pathname;
      if (req.method === "GET" && path === "/favicon.ico") {
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.method === "GET" && Object.hasOwn(resources, path)) {
        if (path === "/account")
          res.setHeader(
            "Content-Security-Policy",
            "default-src 'self';script-src 'self' 'unsafe-inline' " +
              identity.issuer +
              " https://challenges.cloudflare.com; connect-src 'self' " +
              identity.issuer +
              " https://*.clerk.com;frame-src https://challenges.cloudflare.com " +
              identity.issuer +
              ";img-src 'self' data: https://img.clerk.com;style-src 'self' 'unsafe-inline';font-src 'self' data:;form-action 'self';frame-ancestors 'none';base-uri 'none'",
          );
        const [data, type] = resources[path];
        res.writeHead(200, {
          "Content-Type": type + "; charset=utf-8",
          "Content-Encoding": "gzip",
        });
        res.end(data);
        return;
      }
      if (req.method !== "POST" || !/^\/api\/[a-z-]+$/.test(path))
        return send(404, {});
      const webhook = path === "/api/stripe-webhook";
      if (
        !webhook &&
        (req.headers.origin !== origin ||
          req.headers["content-type"] !== "application/json")
      )
        return send(403, {});
      const buf = [];
      let count = 0;
      for await (const data of req) {
        count += data.length;
        if (
          count >
          (webhook ? 160000 : path === "/api/read-resume" ? 4100000 : 26000)
        )
          fail(413, "Request too large.");
        buf.push(data);
      }
      const raw = Buffer.concat(buf).toString("utf8");
      if (webhook) {
        await billing.webhook(raw, req.headers["stripe-signature"]);
        return send(200, { ok: true });
      }
      let cookie = req.headers.cookie?.match(
        /(?:^|;\s*)mast_preview=([a-f0-9]{64})(?:;|$)/,
      )?.[1];
      if (!cookie) {
        cookie = randomBytes(32).toString("hex");
        res.setHeader(
          "Set-Cookie",
          "mast_preview=" +
            cookie +
            "; Path=/; HttpOnly; SameSite=Lax; Max-Age=2678400",
        );
      }
      const action = path.slice(5),
        args = JSON.parse(raw),
        hash = digest(cookie);
      if (action === "identify" || action === "logout") {
        const next =
          action === "identify"
            ? await identity.attach(hash, args.token)
            : await identity.logout(hash);
        res.setHeader(
          "Set-Cookie",
          "mast_preview=" +
            next +
            "; Path=/; HttpOnly; SameSite=Lax; Max-Age=2678400" +
            (origin.startsWith("https:") ? "; Secure" : ""),
        );
        return send(200, { ok: true });
      }
      const principal = await identity.resolve(
        hash,
        ["checkout", "confirm"].includes(action),
      );
      if (!principal && ["checkout", "confirm"].includes(action))
        fail(401, "Sign in to keep the pass on your account.");
      const result = await dispatch(principal || hash, action, args);
      if (action === "status")
        Object.assign(result, {
          account: !!principal,
          canLogin: !!identity.valid,
          owner: principal ? digest(principal).slice(0, 16) : null,
        });
      send(200, result);
    } catch (err) {
      if (!err.status)
        console.warn(
          "Review error",
          err.name,
          err.cause?.code || err.code,
          err.stack?.split("\n")[1]?.slice(0, 130),
        );
      const code = Number.isInteger(err.status) ? err.status : 502;
      send(code, {
        error: err.status
          ? err.message
          : "The provider could not complete that request. Retry in a moment.",
      });
    }
  });
  server.listen(port, "127.0.0.1", () =>
    console.log("Private review listening on " + origin),
  );
  return server;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) start();
