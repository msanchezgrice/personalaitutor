import { resolveLearnerRoleLabel, type UserProfile } from "@aitutor/shared";
import { learnerSiteCanonical } from "@/lib/learner-site-canonical";
import { getLatestCareerMapForProfile } from "@/lib/career-map/store";
import { getProofSite } from "@/lib/proof/site-store";
import { careerMapPostedTitle } from "@/lib/proof/website-page-data";
import { isProofSiteLive } from "@/lib/proof/site-publication";
import { getProofWebsiteConfig } from "@/lib/proof/website-store";
import { getSiteUrl } from "@/lib/site";

/**
 * The public title a published profile shows visitors, for its share image.
 * The same order as the page (buildProofPageData): a saved website design's
 * target title, else a live proof site's new title, else the posted title on
 * the learner's Career Map, else the profile role label. Drafts never reach
 * here, and neither does the learner's previous role: the "before -> now"
 * pair is their private cheat sheet. Any failed read falls through.
 */
export async function publicProfileShareTitle(profile: UserProfile): Promise<string> {
  const roleLabel = resolveLearnerRoleLabel({ headline: profile.headline, careerPathId: profile.careerPathId });
  if (!profile.published) return roleLabel;
  const website = await getProofWebsiteConfig(profile.id).catch(() => null);
  const designed = website?.targetTitle?.trim();
  if (designed) return designed;
  const site = await getProofSite(profile.id).catch(() => null);
  if (site && (await isProofSiteLive({ site, profilePublished: true }).catch(() => false))) {
    return site.newTitle?.trim() || roleLabel;
  }
  // No live site: the page shows the Career Map's posted title, so the image does too.
  const map = await getLatestCareerMapForProfile(profile.id).catch(() => null);
  return careerMapPostedTitle(map?.map)?.trim() || roleLabel;
}

/** The address printed on a share image, without the scheme. */
export function publicShareDisplayUrl(input: { handle: string; path?: string }): string {
  const canonical =
    learnerSiteCanonical({ handle: input.handle, isPublic: true, path: input.path }) ??
    `${getSiteUrl()}/u/${input.handle}${input.path ?? ""}`;
  return canonical.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/** A route segment as text. Next has already decoded it; a stray "%" must not throw. */
export function shareRouteParam(raw: string | undefined): string {
  const value = (raw ?? "").trim();
  try {
    return decodeURIComponent(value).trim();
  } catch {
    return value;
  }
}
