// Shared helpers for scripts/career-catalog/{refresh-counts,discover-titles}.mjs.
// Plain Node (no dependencies). Mirrors apps/web/lib/career-catalog/treg.ts,
// which the web app uses; these scripts cannot import TypeScript.
//
// What a count means: US job postings in the last 30 days whose title contains
// every word of the catalog title, in any order (an unquoted Hirebase title
// filter), from one job index (Hirebase via treg). Titles are sent as is,
// unquoted, so numbers stay comparable with counts-snapshot.json.
//
// The token is read from process.env.TREG_TOKEN and is never printed.
import { readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const FAMILIES_DIR = path.join(ROOT, "packages/shared/src/career-catalog/families");
export const SNAPSHOT_PATH = path.join(ROOT, "packages/shared/src/career-catalog/counts-snapshot.json");

export const TREG_DEFAULT_BASE_URL = "https://treg.to";
export const COUNT_ENDPOINT = "hirebase.jobs.search.count";
export const SEARCH_ENDPOINT = "hirebase.jobs.search";
/** hirebase.jobs.search price per job returned (treg catalog, verified 2026-11-14). */
export const SEARCH_USD_PER_RESULT = 0.0015;
export const MAX_PER_MINUTE = 90;

export const titleKey = (title) => String(title).toLowerCase().replace(/\s+/g, " ").trim();

// ---------------------------------------------------------------------------
// Catalog titles (parsed from the family source files)
// ---------------------------------------------------------------------------

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

function parseStringLiteral(literal) {
  if (literal.startsWith('"')) return JSON.parse(literal);
  // single-quoted: unescape \' and re-quote for JSON
  const inner = literal.slice(1, -1).replace(/\\'/g, "'").replace(/"/g, '\\"');
  return JSON.parse(`"${inner}"`);
}

const STRING_RE = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g;
const FIELD_RE = /\b(headline|alsoPostedAs)\s*:\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\[[\s\S]*?\])/g;

/** Headline and alsoPostedAs strings of one family source file, in source order. */
export function parseFamilyTitles(source) {
  const out = [];
  for (const match of stripComments(source).matchAll(FIELD_RE)) {
    const value = match[2];
    if (match[1] === "headline") out.push(parseStringLiteral(value));
    else for (const literal of value.match(STRING_RE) ?? []) out.push(parseStringLiteral(literal));
  }
  return out;
}

/** Every distinct catalog title (each family's headline + alsoPostedAs), first spelling wins. */
export function loadCatalogTitles(dir = FAMILIES_DIR) {
  const files = readdirSync(dir).filter((name) => name.endsWith(".ts")).sort();
  const seen = new Set();
  const titles = [];
  for (const file of files) {
    for (const raw of parseFamilyTitles(readFileSync(path.join(dir, file), "utf8"))) {
      const title = raw.trim();
      const key = titleKey(title);
      if (!title || seen.has(key)) continue;
      seen.add(key);
      titles.push(title);
    }
  }
  if (!titles.length) throw new Error(`no catalog titles found in ${dir}`);
  return titles;
}

// ---------------------------------------------------------------------------
// treg client
// ---------------------------------------------------------------------------

export function readToken(env = process.env) {
  const token = env.TREG_TOKEN?.trim();
  return token || null;
}

export function baseUrl(env = process.env) {
  return (env.TREG_BASE_URL?.trim() || TREG_DEFAULT_BASE_URL).replace(/\/+$/, "");
}

const sleepDefault = (ms) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));

function retryAfterMs(response, attempt) {
  const header = response.headers.get("retry-after");
  const seconds = header == null ? NaN : Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 30_000);
  return Math.min(1000 * 2 ** attempt, 30_000);
}

/**
 * POST {base}/call/{endpoint} with the token header. Retries up to 3 times on
 * 429. Returns { ok: true, json } or { ok: false, reason, status? }; the token
 * never appears in either.
 */
export async function tregCall(endpoint, body, { token, base, fetchImpl = fetch, sleep = sleepDefault } = {}) {
  if (!token) return { ok: false, reason: "token_missing" };
  const url = `${base ?? baseUrl()}/call/${endpoint}`;
  for (let attempt = 0; ; attempt += 1) {
    let response;
    try {
      response = await fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Treg-Token": token },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      return { ok: false, reason: "network_error", message: error?.name ?? "Error" };
    }
    if (response.status === 429) {
      if (attempt >= 3) return { ok: false, reason: "rate_limited", status: 429 };
      await sleep(retryAfterMs(response, attempt));
      continue;
    }
    if (!response.ok) return { ok: false, reason: "http_error", status: response.status };
    try {
      return { ok: true, json: await response.json() };
    } catch {
      return { ok: false, reason: "bad_response", status: response.status };
    }
  }
}

export function countBody(title) {
  return { job_titles: [title], geo_locations: [{ country: "United States" }], days_ago: 30, limit: 0 };
}

/** { ok: true, title, count } or { ok: false, title, reason, status? }. `cost` is the count. */
export async function countPostings(title, options = {}) {
  const result = await tregCall(COUNT_ENDPOINT, countBody(title), options);
  if (!result.ok) return { ok: false, title, reason: result.reason, ...(result.status ? { status: result.status } : {}) };
  const cost = result.json?.cost;
  if (typeof cost !== "number" || !Number.isInteger(cost) || cost < 0) return { ok: false, title, reason: "bad_response" };
  return { ok: true, title, count: cost };
}

/** Counts titles sequentially at most `perMinute` (≤ 90) request starts per minute. */
export async function countMany(titles, { perMinute = 60, onResult, sleep = sleepDefault, now = Date.now, ...options } = {}) {
  const rate = Math.min(Math.max(Math.floor(perMinute), 1), MAX_PER_MINUTE);
  const interval = Math.ceil(60_000 / rate);
  let nextStart = now();
  const results = [];
  for (const title of titles) {
    const wait = nextStart - now();
    if (wait > 0) await sleep(wait);
    nextStart = now() + interval;
    const result = await countPostings(title, { ...options, sleep });
    results.push(result);
    onResult?.(result, results.length, titles.length);
  }
  return results;
}

// ---------------------------------------------------------------------------
// Snapshot
// ---------------------------------------------------------------------------

/** More than 5% of titles failed: the snapshot must not be rewritten. */
export function tooManyFailures(failed, total) {
  return total === 0 || failed / total > 0.05;
}

/** Snapshot object with keys sorted the way build-counts-snapshot.mjs sorts them. */
export function buildSnapshot({ checkedAt, source, counts }) {
  const sorted = {};
  for (const title of Object.keys(counts).sort((a, b) => a.localeCompare(b))) sorted[title] = counts[title];
  return { checkedAt, source, counts: sorted };
}

export function writeJsonAtomic(filePath, value) {
  const tmp = `${filePath}.tmp-${process.pid}`;
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(tmp, filePath);
}

export function utcDay(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Discovery
// ---------------------------------------------------------------------------

const LEADING_LEVEL = /^(?:senior|sr\.?|junior|jr\.?|principal|staff|lead)\s+/i;
const TRAILING_LEVEL = /\s+(?:i{1,3}|iv|v|[1-5])$/i;

/**
 * A posted job title reduced to the comparable job name: bracketed notes,
 * anything after " | ", " - ", " – ", " — " or ", ", leading seniority words
 * and trailing level numbers are dropped. Returns null when nothing usable is left.
 */
export function normaliseDiscoveredTitle(raw) {
  if (typeof raw !== "string") return null;
  let title = raw.replace(/\s+/g, " ").trim();
  title = title.replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
  title = title.split(/\s[|\-–—]\s|,\s|\s\/\s/)[0].trim();
  for (let i = 0; i < 2; i += 1) title = title.replace(LEADING_LEVEL, "").replace(TRAILING_LEVEL, "").trim();
  if (title.length < 3 || title.length > 80 || !/[a-z]/i.test(title)) return null;
  return title;
}

/**
 * Tallies titles not already in the catalog by postings and distinct companies.
 * Jobs are de-duplicated by `_id` (a multi-location posting comes back once per location).
 */
export function tallyJobs(jobs, catalogTitles) {
  const catalogKeys = new Set(catalogTitles.map(titleKey));
  const seenJobs = new Set();
  const byKey = new Map();
  for (const job of jobs) {
    if (!job || typeof job !== "object") continue;
    const id = job._id ?? `${job.company_slug ?? job.company_name ?? ""}|${job.job_title ?? ""}|${job.application_link ?? ""}`;
    if (seenJobs.has(id)) continue;
    seenJobs.add(id);
    const title = normaliseDiscoveredTitle(job.job_title);
    if (!title) continue;
    const key = titleKey(title);
    if (catalogKeys.has(key)) continue;
    let entry = byKey.get(key);
    if (!entry) {
      entry = { key, variants: new Map(), postings: 0, companies: new Set() };
      byKey.set(key, entry);
    }
    entry.postings += 1;
    entry.variants.set(title, (entry.variants.get(title) ?? 0) + 1);
    const company = String(job.company_slug ?? job.company_name ?? "").trim().toLowerCase();
    if (company) entry.companies.add(company);
  }
  return [...byKey.values()]
    .map((entry) => ({
      title: [...entry.variants.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0],
      postings: entry.postings,
      companies: entry.companies.size,
    }))
    .sort((a, b) => b.postings - a.postings || b.companies - a.companies || a.title.localeCompare(b.title));
}

/**
 * Rows to upsert into career_title_candidates. New titles get status "new";
 * an existing row keeps its status (an owner's "rejected" is never reset) and
 * first_seen, and its times_seen goes up by one.
 */
export function mergeCandidates(tally, existingByTitle, today, source) {
  return tally.map((item) => {
    const existing = existingByTitle.get(item.title);
    return {
      title: item.title,
      first_seen: existing?.first_seen ?? today,
      last_seen: today,
      times_seen: (existing?.times_seen ?? 0) + 1,
      companies: item.companies,
      source,
      status: existing?.status ?? "new",
    };
  });
}

/** Results a run may pull: the smaller of --max-results and what --max-usd buys. */
export function resultCap(maxResults, maxUsd) {
  const affordable = Math.floor(maxUsd / SEARCH_USD_PER_RESULT + 1e-9);
  return Math.max(0, Math.min(Math.floor(maxResults), affordable));
}
