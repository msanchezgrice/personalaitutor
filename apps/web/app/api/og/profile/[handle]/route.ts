import { generateProfileOgSvg, jsonError, runtimeFindUserByHandle } from "@/lib/runtime";
import { publicProfileShareTitle } from "@/lib/og/public-share";

export async function GET(_req: Request, context: { params: Promise<{ handle: string }> }) {
  const { handle } = await context.params;
  const profile = await runtimeFindUserByHandle(handle);

  if (!profile || !profile.published) {
    return jsonError("PROFILE_NOT_FOUND", "Profile not found", 404);
  }

  const svg = generateProfileOgSvg({
    name: profile.name,
    handle: profile.handle,
    // The public title only, never profile.headline (it can hold the old job title).
    headline: await publicProfileShareTitle(profile),
    // Neutral label: verification is per skill and shown on the page, never implied for the whole profile.
    status: "Public proof profile",
  });

  return new Response(svg, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "public, max-age=300",
    },
  });
}
