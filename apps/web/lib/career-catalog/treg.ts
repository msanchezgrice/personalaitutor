import "server-only";

/**
 * Posting-count client (build spec §5): Hirebase's job index via treg.
 *
 * What a count means: US job postings in the last 30 days whose title contains
 * every word of the catalog title, in any order (an unquoted Hirebase title
 * filter), from one job index. We send the catalog title string as is,
 * unquoted, because that is how the bundled counts-snapshot.json was measured,
 * so new numbers stay comparable with it.
 *
 * The endpoint (`hirebase.jobs.search.count`, Hirebase `POST /jobs/estimate`)
 * is free. With `limit: 0` it answers `{ "cost": <n> }`; "cost" is the
 * provider's name for the result-count estimate, so `cost` IS the count.
 * Anything else is a typed failure, never a zero.
 *
 * Provider limit: 100 requests per 60 s per key (429 with Retry-After).
 * `countMany` paces at 60 per minute by default and never above 90.
 *
 * The token is read at call time from `TREG_TOKEN`; it is never logged and
 * never returned in a result or message.
 */

export const TREG_DEFAULT_BASE_URL = "https://treg.to";
export const TREG_COUNT_ENDPOINT = "hirebase.jobs.search.count";
/** Stored in `career_title_counts.source`. */
export const TITLE_COUNT_SOURCE = "hirebase via treg";
/** Hard ceiling on pacing; the provider allows 100 per 60 s. */
export const TREG_MAX_PER_MINUTE = 90;
export const TREG_DEFAULT_PER_MINUTE = 60;

const MAX_429_RETRIES = 3;
const MAX_BACKOFF_MS = 30_000;
const REQUEST_TIMEOUT_MS = 20_000;

export type TitleCountFailureReason =
  | "token_missing"
  | "http_error"
  | "rate_limited"
  | "bad_response"
  | "network_error"
  | "aborted";

export type TitleCountSuccess = { ok: true; title: string; count: number };
export type TitleCountFailure = {
  ok: false;
  title: string;
  reason: TitleCountFailureReason;
  status?: number;
  message: string;
};
export type TitleCountResult = TitleCountSuccess | TitleCountFailure;

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;
export type SleepFn = (ms: number, signal?: AbortSignal) => Promise<void>;

export type CountPostingsOptions = {
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
  /** Defaults to `process.env.TREG_TOKEN`. */
  token?: string;
  /** Defaults to `process.env.TREG_BASE_URL` or https://treg.to. */
  baseUrl?: string;
  /** Injectable for tests. */
  sleep?: SleepFn;
};

export function readTregToken(): string | null {
  const token = process.env.TREG_TOKEN?.trim();
  return token ? token : null;
}

export function isTregConfigured(): boolean {
  return readTregToken() !== null;
}

export function tregBaseUrl(): string {
  const raw = process.env.TREG_BASE_URL?.trim();
  return (raw || TREG_DEFAULT_BASE_URL).replace(/\/+$/, "");
}

export function buildCountRequestBody(title: string) {
  return {
    job_titles: [title],
    geo_locations: [{ country: "United States" }],
    days_ago: 30,
    limit: 0,
  };
}

const defaultSleep: SleepFn = (ms, signal) =>
  new Promise((resolve) => {
    if (ms <= 0) return resolve();
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });

function retryAfterMs(response: Response, attempt: number): number {
  const header = response.headers.get("retry-after");
  if (header) {
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, MAX_BACKOFF_MS);
    const at = Date.parse(header);
    if (Number.isFinite(at)) return Math.min(Math.max(at - Date.now(), 0), MAX_BACKOFF_MS);
  }
  return Math.min(1000 * 2 ** attempt, MAX_BACKOFF_MS);
}

function failure(title: string, reason: TitleCountFailureReason, message: string, status?: number): TitleCountFailure {
  return status === undefined ? { ok: false, title, reason, message } : { ok: false, title, reason, status, message };
}

/** A non-negative integer `cost`, or null. Strings, fractions and negatives are not counts. */
export function parseCountBody(body: unknown): number | null {
  if (!body || typeof body !== "object") return null;
  const cost = (body as { cost?: unknown }).cost;
  if (typeof cost !== "number" || !Number.isInteger(cost) || cost < 0) return null;
  return cost;
}

/**
 * Counts US postings (last 30 days) whose title contains every word of
 * `title`. Retries up to 3 times on 429; every other problem is returned as a
 * typed failure without retrying.
 */
export async function countPostings(title: string, options: CountPostingsOptions = {}): Promise<TitleCountResult> {
  const token = options.token?.trim() || readTregToken();
  if (!token) return failure(title, "token_missing", "TREG_TOKEN is not set");

  const fetchImpl: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  const sleep = options.sleep ?? defaultSleep;
  const url = `${(options.baseUrl?.trim() || tregBaseUrl()).replace(/\/+$/, "")}/call/${TREG_COUNT_ENDPOINT}`;
  const body = JSON.stringify(buildCountRequestBody(title));

  for (let attempt = 0; ; attempt += 1) {
    if (options.signal?.aborted) return failure(title, "aborted", "aborted before the request");

    let response: Response;
    try {
      const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
      response = await fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Treg-Token": token },
        body,
        signal,
        cache: "no-store",
      });
    } catch (error) {
      if (options.signal?.aborted) return failure(title, "aborted", "aborted during the request");
      const name = error instanceof Error ? error.name : "Error";
      return failure(title, "network_error", `request failed (${name})`);
    }

    if (response.status === 429) {
      if (attempt >= MAX_429_RETRIES) {
        return failure(title, "rate_limited", `still rate limited after ${MAX_429_RETRIES} retries`, 429);
      }
      await sleep(retryAfterMs(response, attempt), options.signal);
      continue;
    }

    if (!response.ok) {
      return failure(title, "http_error", `provider answered HTTP ${response.status}`, response.status);
    }

    let parsed: unknown;
    try {
      parsed = await response.json();
    } catch {
      return failure(title, "bad_response", "response was not JSON", response.status);
    }
    const count = parseCountBody(parsed);
    if (count === null) {
      return failure(title, "bad_response", "response had no non-negative integer `cost`", response.status);
    }
    return { ok: true, title, count };
  }
}

export type CountManyOptions = CountPostingsOptions & {
  /** Request starts per minute; clamped to 1..90. Default 60. */
  perMinute?: number;
  /** Stop starting new requests once less than `reserveMs` of this budget is left. */
  budgetMs?: number;
  /** Time kept back for one request (and its retries) plus the caller's own work. Default 10 s. */
  reserveMs?: number;
  /** Injectable clock for tests. */
  now?: () => number;
};

export type CountManyResult = {
  /** One result per attempted title, in order. */
  results: TitleCountResult[];
  /** Titles not attempted because the time budget ran out or the run was aborted. */
  notAttempted: string[];
};

/**
 * Counts titles one at a time, starting at most `perMinute` requests per
 * minute, and stops early when the time budget is nearly used.
 */
export async function countMany(titles: readonly string[], options: CountManyOptions = {}): Promise<CountManyResult> {
  const perMinute = Math.min(Math.max(Math.floor(options.perMinute ?? TREG_DEFAULT_PER_MINUTE), 1), TREG_MAX_PER_MINUTE);
  const intervalMs = Math.ceil(60_000 / perMinute);
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? defaultSleep;
  const budgetMs = options.budgetMs ?? Number.POSITIVE_INFINITY;
  const reserveMs = options.reserveMs ?? 10_000;

  const startedAt = now();
  let nextStart = startedAt;
  const results: TitleCountResult[] = [];

  for (let index = 0; index < titles.length; index += 1) {
    const wait = Math.max(0, nextStart - now());
    const elapsed = now() - startedAt;
    if (options.signal?.aborted || elapsed + wait + reserveMs > budgetMs) {
      return { results, notAttempted: titles.slice(index) };
    }
    if (wait > 0) await sleep(wait, options.signal);
    nextStart = now() + intervalMs;
    results.push(await countPostings(titles[index]!, { ...options, sleep }));
  }

  return { results, notAttempted: [] };
}
