import "server-only";

import { CAREER_ROLE_FAMILIES, type CareerRoleFamily } from "@aitutor/shared";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import {
  TITLE_COUNT_SOURCE,
  countMany,
  isTregConfigured,
  type CountManyOptions,
  type TitleCountFailureReason,
} from "./treg";

/**
 * Posting-count table I/O and the daily refresh (build spec §5).
 *
 * Tables (migration supabase/migrations/20261210120000_career_title_counts.sql):
 * - `career_title_counts (title, counted_on, postings_30d, source)`, primary key (title, counted_on);
 * - view `career_title_counts_recent`: the newest (rank 1) and previous (rank 2) row per title.
 * Only the service role reads or writes (RLS on, no policies).
 */

export const CAREER_TITLE_COUNTS_TABLE = "career_title_counts";
export const CAREER_TITLE_COUNTS_RECENT_VIEW = "career_title_counts_recent";
/** Titles refreshed per daily run: ~700 titles turn over about weekly. */
export const TITLE_COUNTS_BATCH_SIZE = 100;

const PAGE_SIZE = 1000;
const UPSERT_CHUNK = 500;

export type StoredTitleCount = {
  title: string;
  /** YYYY-MM-DD (UTC day the count was taken). */
  countedOn: string;
  postings30d: number;
  source: string;
  /** 1 = newest row for the title, 2 = the one before it. */
  rank: 1 | 2;
};

export type TitleCountWrite = { title: string; countedOn: string; postings30d: number; source: string };

/**
 * True when the database may be used: not in memory persistence mode (tests)
 * and the Supabase service credentials are present.
 */
export function isTitleCountStoreConfigured(): boolean {
  if (process.env.PERSISTENCE_MODE?.trim().toLowerCase() === "memory") return false;
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  return Boolean(url && key);
}

const titleKey = (title: string) => title.toLowerCase().replace(/\s+/g, " ").trim();

/** Every distinct catalog title (each family's headline, then its `alsoPostedAs`), first spelling wins. */
export function catalogTitles(families: readonly CareerRoleFamily[] = CAREER_ROLE_FAMILIES): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const family of families) {
    for (const raw of [family.headline, ...family.alsoPostedAs]) {
      const title = typeof raw === "string" ? raw.trim() : "";
      if (!title) continue;
      const key = titleKey(title);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(title);
    }
  }
  return out;
}

/** UTC calendar day, YYYY-MM-DD. */
export function utcDay(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function toStoredRow(raw: Record<string, unknown>): StoredTitleCount | null {
  const title = typeof raw.title === "string" ? raw.title : "";
  const countedOn = typeof raw.counted_on === "string" ? raw.counted_on.slice(0, 10) : "";
  const postings30d = typeof raw.postings_30d === "number" ? raw.postings_30d : Number(raw.postings_30d);
  const rank = Number(raw.rank);
  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(countedOn)) return null;
  if (!Number.isInteger(postings30d) || postings30d < 0) return null;
  if (rank !== 1 && rank !== 2) return null;
  return { title, countedOn, postings30d, source: typeof raw.source === "string" ? raw.source : "", rank };
}

/**
 * The newest and previous row for every counted title, from the
 * `career_title_counts_recent` view (paged). Throws on a database error.
 */
export async function loadRecentTitleCounts(): Promise<StoredTitleCount[]> {
  const client = getSupabaseAdminClient();
  const rows: StoredTitleCount[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await client
      .from(CAREER_TITLE_COUNTS_RECENT_VIEW)
      .select("title,counted_on,postings_30d,source,rank")
      .order("title", { ascending: true })
      .order("rank", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`TITLE_COUNTS_READ_FAILED: ${error.message ?? "unknown"}`);
    const page = (data ?? []) as Record<string, unknown>[];
    for (const raw of page) {
      const row = toStoredRow(raw);
      if (row) rows.push(row);
    }
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

/** Normalised title -> newest `counted_on`. */
export function latestCountedOnByTitle(rows: readonly StoredTitleCount[]): Map<string, string> {
  const latest = new Map<string, string>();
  for (const row of rows) {
    const key = titleKey(row.title);
    const current = latest.get(key);
    if (!current || row.countedOn > current) latest.set(key, row.countedOn);
  }
  return latest;
}

/**
 * The `limit` titles to count next: never-counted titles first (catalog
 * order), then by oldest `counted_on` (ties in catalog order).
 */
export function selectTitlesToRefresh(
  titles: readonly string[],
  latest: ReadonlyMap<string, string>,
  limit: number = TITLE_COUNTS_BATCH_SIZE,
): string[] {
  const ranked = titles.map((title, index) => ({ title, index, countedOn: latest.get(titleKey(title)) ?? null }));
  ranked.sort((a, b) => {
    if (a.countedOn === null && b.countedOn !== null) return -1;
    if (a.countedOn !== null && b.countedOn === null) return 1;
    if (a.countedOn !== null && b.countedOn !== null && a.countedOn !== b.countedOn) {
      return a.countedOn < b.countedOn ? -1 : 1;
    }
    return a.index - b.index;
  });
  return ranked.slice(0, Math.max(0, Math.floor(limit))).map((item) => item.title);
}

/**
 * Upserts on (title, counted_on), so a second run on the same day overwrites
 * the same rows. Throws on a database error. Returns the number of rows sent.
 */
export async function upsertTitleCounts(rows: readonly TitleCountWrite[]): Promise<number> {
  if (!rows.length) return 0;
  const client = getSupabaseAdminClient();
  for (let index = 0; index < rows.length; index += UPSERT_CHUNK) {
    const chunk = rows.slice(index, index + UPSERT_CHUNK).map((row) => ({
      title: row.title,
      counted_on: row.countedOn,
      postings_30d: row.postings30d,
      source: row.source,
    }));
    const { error } = await client.from(CAREER_TITLE_COUNTS_TABLE).upsert(chunk, { onConflict: "title,counted_on" });
    if (error) throw new Error(`TITLE_COUNTS_WRITE_FAILED: ${error.message ?? "unknown"}`);
  }
  return rows.length;
}

export type TitleCountRefreshFailure = { title: string; reason: TitleCountFailureReason; status?: number };

export type TitleCountRefreshSummary =
  | { status: "skipped"; reason: "TREG_TOKEN missing" }
  | {
      status: "done";
      countedOn: string;
      source: string;
      catalogTitles: number;
      selected: number;
      attempted: number;
      written: number;
      failed: number;
      failures: TitleCountRefreshFailure[];
      /** Selected but not attempted because the time budget ran out. */
      notAttempted: number;
    };

export type RefreshOptions = Pick<CountManyOptions, "fetchImpl" | "sleep" | "now" | "signal" | "perMinute" | "reserveMs"> & {
  /** Day the counts are stored under; defaults to today (UTC). */
  today?: Date;
  /** Titles per run; default 100. */
  batchSize?: number;
  /** Time budget for counting, in ms. */
  budgetMs?: number;
  /** Override the catalog (tests). */
  titles?: readonly string[];
};

/**
 * The daily job: count the catalog titles with the oldest (or no) count and
 * upsert them under today's date. Failed titles are reported and never
 * written. Does nothing when `TREG_TOKEN` is missing. Throws when the store is
 * not configured or a database call fails (the route turns that into an error
 * response).
 */
export async function refreshCatalogTitleCounts(options: RefreshOptions = {}): Promise<TitleCountRefreshSummary> {
  if (!isTregConfigured()) return { status: "skipped", reason: "TREG_TOKEN missing" };
  if (!isTitleCountStoreConfigured()) throw new Error("TITLE_COUNTS_STORE_UNAVAILABLE");

  const countedOn = utcDay(options.today ?? new Date());
  const titles = options.titles ?? catalogTitles();
  const latest = latestCountedOnByTitle(await loadRecentTitleCounts());
  const selected = selectTitlesToRefresh(titles, latest, options.batchSize ?? TITLE_COUNTS_BATCH_SIZE);

  const { results, notAttempted } = await countMany(selected, {
    fetchImpl: options.fetchImpl,
    sleep: options.sleep,
    now: options.now,
    signal: options.signal,
    perMinute: options.perMinute,
    reserveMs: options.reserveMs,
    budgetMs: options.budgetMs,
  });

  const writes: TitleCountWrite[] = [];
  const failures: TitleCountRefreshFailure[] = [];
  for (const result of results) {
    if (result.ok) {
      writes.push({ title: result.title, countedOn, postings30d: result.count, source: TITLE_COUNT_SOURCE });
    } else {
      failures.push(
        result.status === undefined
          ? { title: result.title, reason: result.reason }
          : { title: result.title, reason: result.reason, status: result.status },
      );
    }
  }

  const written = await upsertTitleCounts(writes);

  return {
    status: "done",
    countedOn,
    source: TITLE_COUNT_SOURCE,
    catalogTitles: titles.length,
    selected: selected.length,
    attempted: results.length,
    written,
    failed: failures.length,
    failures,
    notAttempted: notAttempted.length,
  };
}
