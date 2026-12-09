import { NextResponse } from "next/server";
import { getSiteUrl } from "@/lib/site";
import { resolveVerifiedBadge } from "@/lib/badges/resolve-badge";
import {
  buildBadgeSvgUrl,
  buildBadgeVerifyUrl,
  buildLinkedInAddToProfileUrl,
} from "@/lib/badges/types";

export async function GET(
  _req: Request,
  context: { params: Promise<{ badgeId: string }> },
) {
  const { badgeId } = await context.params;
  const badge = await resolveVerifiedBadge(badgeId);

  if (!badge) {
    return NextResponse.json(
      {
        ok: false,
        verified: false,
        error: {
          code: "BADGE_NOT_FOUND",
          message: "Verified skill badge not found.",
        },
      },
      {
        status: 404,
        headers: {
          "cache-control": "public, max-age=60",
        },
      },
    );
  }

  const siteUrl = getSiteUrl();
  const verifyUrl = buildBadgeVerifyUrl(badge.badgeId, siteUrl);
  const svgUrl = buildBadgeSvgUrl(badge.badgeId, siteUrl);
  const profileUrl = `${siteUrl}${badge.profilePath}`;
  const linkedInAddUrl = badge.isDemo
    ? null
    : buildLinkedInAddToProfileUrl(badge, siteUrl);

  return NextResponse.json(
    {
      ok: true,
      verified: !badge.isDemo,
      isDemo: badge.isDemo,
      badge: {
        ...badge,
        verifyUrl,
        svgUrl,
        profileUrl,
        linkedInAddUrl,
      },
    },
    {
      status: 200,
      headers: {
        "cache-control": "public, max-age=300, s-maxage=300, stale-while-revalidate=600",
        "access-control-allow-origin": "*",
      },
    },
  );
}
