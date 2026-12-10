/**
 * Paginates PostgREST `.range(from, to)` queries so batched `.in(...)` reads
 * never silently truncate at PostgREST's default 1,000-row cap.
 *
 * For typical learners (< pageSize rows), this runs exactly 1 query.
 * Only when a full page of `pageSize` rows is returned does it fetch the next
 * slice, with a safety cap so a pathological table cannot loop forever.
 * Hitting the cap logs a warning; callers log their own page errors.
 */
export const DEFAULT_POSTGREST_PAGE_SIZE = 1000;
const MAX_PAGES = 50;

export async function fetchAllPagedRows<T>(
  fetchPage: (from: number, to: number) => Promise<T[]>,
  pageSize: number = DEFAULT_POSTGREST_PAGE_SIZE,
  /** Names the read in the warning logged when the page cap is hit. */
  label: string = "rows",
): Promise<T[]> {
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const results: T[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * safePageSize;
    const to = from + safePageSize - 1;
    const rows = await fetchPage(from, to);
    if (!rows.length) return results;
    results.push(...rows);
    if (rows.length < safePageSize) return results;
  }
  console.warn(
    `[supabase-paging] ${label}: stopped at the ${MAX_PAGES}-page cap after ${results.length} rows; later rows were not read`,
  );
  return results;
}
