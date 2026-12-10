import { jsonError } from "@aitutor/shared";
import { runtimeFindUserByHandle } from "@/lib/runtime";
import { profileShareImageElement, renderShareImage } from "@/components/proof/share-image";
import { publicProfileShareTitle, publicShareDisplayUrl, shareRouteParam } from "@/lib/og/public-share";

/**
 * 1200x630 PNG share image for a published learner profile (name and public
 * title). Unknown or unpublished profiles get a JSON 404; a render failure
 * gets a JSON 500, so a crawler never caches a broken image.
 */
export async function GET(_req: Request, context: { params: Promise<{ handle: string }> }) {
  try {
    const { handle: rawHandle } = await context.params;
    const handle = shareRouteParam(rawHandle);
    const profile = handle ? await runtimeFindUserByHandle(handle) : null;
    if (!profile || !profile.published) return jsonError("PROFILE_NOT_FOUND", "Profile not found", 404);

    const title = await publicProfileShareTitle(profile);
    return await renderShareImage(
      profileShareImageElement({ name: profile.name, title, url: publicShareDisplayUrl({ handle: profile.handle }) }),
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : "UNKNOWN";
    return jsonError("PROFILE_OG_FAILED", "Could not render the image", 500, { reason: reason.slice(0, 200) });
  }
}
