import { resolveVerifiedBadge } from "@/lib/badges/resolve-badge";
import {
  renderVerifiedBadgeSvg,
  type BadgeSvgVariant,
} from "@/lib/badges/render-badge-svg";

export async function GET(
  req: Request,
  context: { params: Promise<{ badgeId: string }> },
) {
  const { badgeId } = await context.params;
  const badge = await resolveVerifiedBadge(badgeId);

  if (!badge) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: {
          code: "BADGE_NOT_FOUND",
          message: "Verified skill badge not found.",
        },
      }),
      {
        status: 404,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "public, max-age=60",
        },
      },
    );
  }

  const url = new URL(req.url);
  const variantParam = url.searchParams.get("variant")?.toLowerCase();
  const variant: BadgeSvgVariant = variantParam === "compact" ? "compact" : "card";
  const isDownload = url.searchParams.get("download") === "1";

  const svg = renderVerifiedBadgeSvg(badge, { variant });
  const headers: Record<string, string> = {
    "content-type": "image/svg+xml; charset=utf-8",
    "cache-control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'",
    "access-control-allow-origin": "*",
  };

  if (isDownload) {
    const safeFileSlug = badge.badgeId.replace(/[^a-z0-9-]/gi, "-");
    headers["content-disposition"] = `attachment; filename="verified-badge-${safeFileSlug}.svg"`;
  }

  return new Response(svg, { status: 200, headers });
}
