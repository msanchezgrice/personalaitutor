import { resolveLearnerRoleLabel, type UserProfile } from "@aitutor/shared";
import { learnerSiteCanonical } from "@/lib/learner-site-canonical";
import { getProofSite } from "@/lib/proof/site-store";
import { isProofSiteLive } from "@/lib/proof/site-publication";
import { getProofWebsiteConfig } from "@/lib/proof/website-store";
import { getSiteUrl } from "@/lib/site";

/**
 * The public title a published profile shows visitors, for its share image.
 * Mirrors the page metadata: a live proof site's new title (website target
 * title wins), else a saved website design's target title, else the profile
 * role label. Drafts never reach here, and neither does the learner's
 * previous role: the "before -> now" pair is their private cheat sheet.
 * Any failed read falls back to the role label.
 */
export async function publicProfileShareTitle(profile: UserProfile): Promise<string> {
  const roleLabel = resolveLearnerRoleLabel({ headline: profile.headline, careerPathId: profile.careerPathId });
  if (!profile.published) return roleLabel;
  const website = await getProofWebsiteConfig(profile.id).catch(() => null);
  const site = await getProofSite(profile.id).catch(() => null);
  if (site && (await isProofSiteLive({ site, profilePublished: true }).catch(() => false))) {
    return website?.targetTitle?.trim() || site.newTitle?.trim() || roleLabel;
  }
  return website?.targetTitle?.trim() || roleLabel;
}

/** The address printed on a share image, without the scheme. */
export function publicShareDisplayUrl(input: { handle: string; path?: string }): string {
  const canonical =
    learnerSiteCanonical({ handle: input.handle, isPublic: true, path: input.path }) ??
    `${getSiteUrl()}/u/${input.handle}${input.path ?? ""}`;
  return canonical.replace(/^https?:\/\//, "").replace(/\/$/, "");
}
