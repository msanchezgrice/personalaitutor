import "server-only";

import { applyTitleCountOverlay, type TitleCountOverlayEntry } from "@aitutor/shared";
import { isTitleCountStoreConfigured, loadRecentTitleCounts } from "./counts-store";

/** A successful load is reused for a day. */
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
/** After a failed load, wait this long before asking the database again. */
const FAILURE_TTL_MS = 5 * 60 * 1000;

export type PreviousTitleCount = { count: number; checkedAt: string };

type LoadedCounts = {
  source: "database" | "snapshot";
  applied: number;
  previous: Record<string, PreviousTitleCount>;
};

const SNAPSHOT_RESULT: LoadedCounts = { source: "snapshot", applied: 0, previous: {} };

let cached: { value: LoadedCounts; expiresAt: number } | null = null;
let inflight: Promise<LoadedCounts> | null = null;

async function loadFromDatabase(): Promise<LoadedCounts> {
  if (!isTitleCountStoreConfigured()) return SNAPSHOT_RESULT;
  const rows = await loadRecentTitleCounts();
  const latest: TitleCountOverlayEntry[] = [];
  const previous: Record<string, PreviousTitleCount> = {};
  for (const row of rows) {
    if (row.rank === 1) latest.push({ title: row.title, count: row.postings30d, checkedAt: row.countedOn });
    else previous[row.title] = { count: row.postings30d, checkedAt: row.countedOn };
  }
  const applied = applyTitleCountOverlay(latest);
  if (applied === 0) return SNAPSHOT_RESULT;
  return { source: "database", applied, previous };
}

async function getLoadedCounts(): Promise<LoadedCounts> {
  const now = Date.now();
  if (cached && cached.expiresAt > now) return cached.value;
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const value = await loadFromDatabase();
      cached = { value, expiresAt: Date.now() + CACHE_TTL_MS };
      return value;
    } catch {
      // Keep the snapshot (and any overlay from an earlier good load) in use.
      cached = { value: SNAPSHOT_RESULT, expiresAt: Date.now() + FAILURE_TTL_MS };
      return SNAPSHOT_RESULT;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/**
 * Loads the newest posting counts from the database (cached for a day) and
 * applies them over the bundled snapshot with `applyTitleCountOverlay`, so the
 * synchronous catalog helpers in `@aitutor/shared` return current numbers.
 * Call it at the top of any server page or route that shows a count. It never
 * throws: when the table is empty or unreachable the snapshot stays in use.
 * Concurrent callers share one load. Without Supabase env (local, tests) it
 * returns the snapshot without any I/O.
 */
export async function ensureLiveTitleCounts(): Promise<{ source: "database" | "snapshot"; applied: number }> {
  try {
    const { source, applied } = await getLoadedCounts();
    return { source, applied };
  } catch {
    return { source: "snapshot", applied: 0 };
  }
}

/**
 * For each title that has counts on two or more dates: the count before the
 * newest one, keyed by the exact catalog title string. Titles with one date are
 * absent, so callers show a change only when it exists. Never throws; returns
 * an empty object when the table is empty or unreachable.
 */
export async function getPreviousTitleCounts(): Promise<Record<string, PreviousTitleCount>> {
  try {
    const { previous } = await getLoadedCounts();
    return { ...previous };
  } catch {
    return {};
  }
}

/** Forgets the cached load (tests). Does not clear the overlay; use `clearTitleCountOverlay` for that. */
export function resetLiveTitleCountsCache(): void {
  cached = null;
  inflight = null;
}
