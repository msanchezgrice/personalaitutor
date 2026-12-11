import { isSyntheticOrQaHandle } from "@/lib/handle-hygiene";
import { isReservedProfileHandle } from "@/lib/reserved-handles";
import { getLearnerSitesDomain, isLearnerSiteHandle, learnerSiteUrl } from "@/lib/learner-sites";

/**
 * Canonical URL for a learner's public page on their own subdomain
 * (`https://{handle}.myaiskilltutor.app{path}`), or null when the page should
 * keep its /u/{handle} canonical: not public by the existing rules (profile
 * published, and for a post the post published too), a test or QA account
 * (kept out of search, lib/handle-hygiene.ts), a built-in example handle, or a
 * handle that cannot be a subdomain label.
 */
export function learnerSiteCanonical(
  input: { handle: string; isPublic: boolean; path?: string },
  domain: string = getLearnerSitesDomain(),
): string | null {
  if (!input.isPublic) return null;
  const handle = input.handle.trim().toLowerCase();
  if (isSyntheticOrQaHandle(handle) || isReservedProfileHandle(handle) || !isLearnerSiteHandle(handle)) return null;
  return learnerSiteUrl(handle, domain, input.path);
}

/**
 * Whether a learner's public pages belong in the main site's sitemap.xml:
 * only when they are public and indexable there and their canonical stays on
 * the main site (/u/{handle}). Pages whose canonical is the learner's own
 * address are listed in that host's own sitemap (lib/learner-site-sitemap.ts),
 * never in www's. Same rule the pages use for their canonical, so the two
 * cannot drift.
 */
export function mainSiteSitemapListsLearner(
  input: { handle: string; published: boolean },
  domain: string = getLearnerSitesDomain(),
): boolean {
  if (!input.published || isSyntheticOrQaHandle(input.handle)) return false;
  return learnerSiteCanonical({ handle: input.handle, isPublic: true }, domain) === null;
}
