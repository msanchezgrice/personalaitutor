import { isSyntheticOrQaHandle } from "@/lib/handle-hygiene";
import { isReservedProfileHandle } from "@/lib/reserved-handles";
import { isLearnerSiteHandle, learnerSiteUrl } from "@/lib/learner-sites";

/**
 * /gallery ("Sites learners built"): which proof sites are listed, and what a
 * card shows. Pure, so the rules are unit tested (tests/unit/gallery.test.ts);
 * the data comes from lib/gallery-data.ts.
 *
 * Listed: a published profile (the rule the employer talent list uses), not a
 * test or QA account (lib/handle-hygiene.ts), not one of the built-in example
 * handles (Maya Ortiz, Alex Chen: fictional, so never mixed in as real), with
 * a proof site that is live by the existing draft-vs-live rule
 * (lib/proof/site-publication.ts). Nothing is padded: a card shows only what
 * the learner wrote on their site.
 */

export type GalleryProfile = { learnerProfileId: string; handle: string; name: string; published: boolean };
export type GallerySite = { newTitle: string; tagline: string; translations: Array<{ before: string; now: string }> };
export type GalleryRow = { profile: GalleryProfile; site: GallerySite | null; live: boolean };

export type GalleryEntry = {
  handle: string;
  name: string;
  /** The new title from the proof site. */
  title: string;
  tagline: string;
  /** Up to two "now" lines from the site's translations (what their old work became). */
  highlights: string[];
  /** https://{handle}.{LEARNER_SITES_DOMAIN} */
  url: string;
};

/** Most cards on the page. */
export const GALLERY_MAX_ENTRIES = 48;
/** Below this many real sites the page says plainly that the gallery is just starting. */
export const GALLERY_FULL_THRESHOLD = 3;
const MAX_HIGHLIGHTS = 2;

/** The talent list's visibility rule plus the gallery's exclusions; no proof-site check. */
export function isGalleryCandidate(profile: GalleryProfile): boolean {
  if (!profile.published) return false;
  const handle = typeof profile.handle === "string" ? profile.handle.trim().toLowerCase() : "";
  if (!handle) return false;
  if (isSyntheticOrQaHandle(handle) || isReservedProfileHandle(handle) || !isLearnerSiteHandle(handle)) return false;
  return Boolean(profile.name?.trim());
}

function highlightsFor(site: GallerySite): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const row of site.translations ?? []) {
    const now = typeof row?.now === "string" ? row.now.trim() : "";
    if (!now || seen.has(now.toLowerCase())) continue;
    seen.add(now.toLowerCase());
    out.push(now);
    if (out.length >= MAX_HIGHLIGHTS) break;
  }
  return out;
}

/** Cards for the gallery, in the order given, one per handle. */
export function buildGalleryEntries(rows: GalleryRow[], options: { domain: string; limit?: number }): GalleryEntry[] {
  const limit = options.limit ?? GALLERY_MAX_ENTRIES;
  const seen = new Set<string>();
  const entries: GalleryEntry[] = [];
  for (const row of rows) {
    if (entries.length >= limit) break;
    if (!row.live || !row.site || !isGalleryCandidate(row.profile)) continue;
    const title = row.site.newTitle?.trim();
    if (!title) continue;
    const handle = row.profile.handle.trim().toLowerCase();
    if (seen.has(handle)) continue;
    seen.add(handle);
    entries.push({
      handle,
      name: row.profile.name.trim(),
      title,
      tagline: row.site.tagline?.trim() ?? "",
      highlights: highlightsFor(row.site),
      url: learnerSiteUrl(handle, options.domain),
    });
  }
  return entries;
}

/** True when the page should add its "just getting started" line instead of padding. */
export function galleryIsSparse(count: number): boolean {
  return count < GALLERY_FULL_THRESHOLD;
}
