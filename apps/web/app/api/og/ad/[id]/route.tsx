import { ImageResponse } from "next/og";
import { AD_LANDINGS } from "@/lib/ad-landings";
import { adCreativeElement, adCreativeSize } from "@/lib/ad-creatives";
import { AD_2026_12B_SIZE, ad2026_12bElement, type AdFormat } from "@/lib/ad-creatives-2026-12b";
import { loadCareerMapOgFonts } from "@/components/career-map/og-image";
import { ensureLiveTitleCounts } from "@/lib/career-catalog/live-counts";

/**
 * PNG for one ad, fetched by Meta when the ad is created.
 * - Model Lab launch set (2026-12-08): /api/og/ad/<landing id>, one size each.
 * - Career-map set (2026-12b): /api/og/ad/<ad id>?format=feed|story; counts
 *   are read when the image renders, and a title under its floor 404s.
 */
export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const headers = { "cache-control": "public, max-age=3600, s-maxage=86400" };

  const landing = AD_LANDINGS.find((item) => item.id === id);
  const legacy = landing ? adCreativeElement(landing) : null;
  if (landing && legacy) {
    const { width, height } = adCreativeSize(landing);
    const fonts = await loadCareerMapOgFonts();
    return new ImageResponse(legacy, { width, height, fonts: fonts.length ? fonts : undefined, headers });
  }

  const requested = new URL(req.url).searchParams.get("format");
  const format: AdFormat = requested === "story" ? "story" : "feed";
  await ensureLiveTitleCounts();
  const element = ad2026_12bElement(id, format);
  if (!element) return new Response("Not found", { status: 404 });
  const fonts = await loadCareerMapOgFonts().catch(() => []);
  return new ImageResponse(element, { ...AD_2026_12B_SIZE[format], fonts: fonts.length ? fonts : undefined, headers });
}
