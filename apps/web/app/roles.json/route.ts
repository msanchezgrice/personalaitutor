import { CATALOG_CACHE_CONTROL, buildRolesJson } from "@/lib/career-catalog/pages";
import { ensureLiveTitleCounts } from "@/lib/career-catalog/live-counts";
import { getSiteUrl } from "@/lib/site";

// Counts change at most daily.
export const revalidate = 3600;

export async function GET() {
  await ensureLiveTitleCounts();
  const body = buildRolesJson(getSiteUrl());
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": CATALOG_CACHE_CONTROL,
      "Access-Control-Allow-Origin": "*",
    },
  });
}
