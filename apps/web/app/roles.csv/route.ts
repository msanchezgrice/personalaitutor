import { CATALOG_CACHE_CONTROL, buildRolesCsv } from "@/lib/career-catalog/pages";
import { ensureLiveTitleCounts } from "@/lib/career-catalog/live-counts";

// Counts change at most daily.
export const revalidate = 3600;

export async function GET() {
  await ensureLiveTitleCounts();
  return new Response(buildRolesCsv(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="myaiskilltutor-job-titles.csv"',
      "Cache-Control": CATALOG_CACHE_CONTROL,
      "Access-Control-Allow-Origin": "*",
    },
  });
}
