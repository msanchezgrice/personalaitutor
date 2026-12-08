import { ImageResponse } from "next/og";
import { AD_LANDINGS } from "@/lib/ad-landings";
import { adCreativeElement, adCreativeSize } from "@/lib/ad-creatives";

/** PNG for one Model Lab launch ad, fetched by Meta when the ad is created. */
export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const landing = AD_LANDINGS.find((item) => item.id === id);
  const element = landing ? adCreativeElement(landing) : null;
  if (!landing || !element) return new Response("Not found", { status: 404 });
  const { width, height } = adCreativeSize(landing);
  return new ImageResponse(element, {
    width,
    height,
    headers: { "cache-control": "public, max-age=3600, s-maxage=86400" },
  });
}
