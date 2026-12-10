import { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@aitutor/shared";
import { requireCronSecret } from "@/lib/cron-auth";
import { TITLE_COUNTS_BATCH_SIZE, refreshCatalogTitleCounts } from "@/lib/career-catalog/counts-store";

export const maxDuration = 300;

/** Counting stops starting new requests after this, leaving time to write. */
const COUNT_BUDGET_MS = 240_000;

/**
 * Vercel cron entry (crons send GET), daily: refresh the posting counts of the
 * ~100 catalog titles with the oldest (or no) count in `career_title_counts`,
 * so the ~700 titles turn over about weekly (build spec §5). Guarded by
 * CRON_SECRET (fails closed). POST runs the same job by hand with the same
 * secret; `?limit=N` (1–100) counts fewer titles.
 *
 * Counts are US postings in the last 30 days whose title contains every word
 * of the catalog title, from one job index (Hirebase via treg). A failed title
 * is reported and never written as 0. Without TREG_TOKEN it does nothing.
 */
async function run(req: NextRequest) {
  const unauthorized = requireCronSecret(req);
  if (unauthorized) return unauthorized;

  const limitParam = Number(req.nextUrl.searchParams.get("limit"));
  const batchSize =
    Number.isInteger(limitParam) && limitParam >= 1 ? Math.min(limitParam, TITLE_COUNTS_BATCH_SIZE) : TITLE_COUNTS_BATCH_SIZE;

  let summary: Awaited<ReturnType<typeof refreshCatalogTitleCounts>>;
  try {
    summary = await refreshCatalogTitleCounts({ batchSize, budgetMs: COUNT_BUDGET_MS });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    const code = message.startsWith("TITLE_COUNTS_STORE_UNAVAILABLE") ? "TITLE_COUNTS_STORE_UNAVAILABLE" : "TITLE_COUNTS_REFRESH_FAILED";
    return jsonError(code, "Posting counts could not be refreshed", code === "TITLE_COUNTS_STORE_UNAVAILABLE" ? 503 : 502, {
      recoveryAction:
        code === "TITLE_COUNTS_STORE_UNAVAILABLE"
          ? "Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY and apply migration 20261210120000_career_title_counts.sql"
          : "Check the career_title_counts table and retry",
    });
  }

  if (summary.status === "skipped") {
    return jsonOk({ skipped: summary.reason });
  }

  return jsonOk({
    countedOn: summary.countedOn,
    source: summary.source,
    catalogTitles: summary.catalogTitles,
    selected: summary.selected,
    attempted: summary.attempted,
    written: summary.written,
    failed: summary.failed,
    failures: summary.failures,
    notAttempted: summary.notAttempted,
  });
}

export async function GET(req: NextRequest) {
  return run(req);
}

export async function POST(req: NextRequest) {
  return run(req);
}
