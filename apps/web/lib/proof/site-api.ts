import "server-only";
import { z } from "zod";
import { toCareerMapView, type CareerMapRecord, type CareerMapView, type ProofSite, type UserProfile } from "@aitutor/shared";
import { getLatestCareerMapForProfile } from "@/lib/career-map/store";
import { isProofSiteLive } from "@/lib/proof/site-publication";
import { getProofSite } from "@/lib/proof/site-store";
import { defaultProofWebsiteConfig } from "@/lib/proof/website-config";
import { getProofWebsiteConfig, saveProofWebsiteConfig } from "@/lib/proof/website-store";
import {
  DEFAULT_SITE_ACCENT,
  DEFAULT_SITE_STYLE,
  normalizeSiteAccent,
  normalizeSiteStyle,
  type SiteAccent,
  type SiteStyle,
} from "@/lib/proof/site-style";

/** Body of PUT /api/proof/site. Limits match the draft schema and the learner_profiles columns. */
export const proofSiteUpdateSchema = z.object({
  handle: z.string().trim().min(1).max(64),
  newTitle: z.string().trim().min(4).max(80),
  previousRole: z.string().trim().max(140).nullable().optional(),
  tagline: z.string().trim().min(8).max(140),
  bio: z.string().trim().min(40).max(1200),
  translations: z
    .array(z.object({ before: z.string().trim().min(4).max(160), now: z.string().trim().min(4).max(90) }))
    .max(6),
  contactEmail: z.union([z.string().trim().email().max(254), z.literal("")]).nullable().optional(),
  linkedinUrl: z.string().trim().max(300).nullable().optional(),
  /** Page style and accent (lib/proof/site-style.ts). Unknown values fall back to the defaults. */
  style: z.string().max(20).optional(),
  accent: z.string().max(20).optional(),
});
export type ProofSiteUpdateInput = z.infer<typeof proofSiteUpdateSchema>;

export type ProofSiteState = {
  site: ProofSite | null;
  profile: { handle: string; name: string; published: boolean };
  map: CareerMapView | null;
  /** Visitors see this site (published profile + an explicit publish from the editor). */
  siteLive: boolean;
  /** Page style and accent, from the saved website design (defaults when none). */
  style: SiteStyle;
  accent: SiteAccent;
};

/**
 * The page style and accent are stored with the Website Builder design (the
 * proof_site.website settings row), so no proof_sites column is needed. Reads
 * fall back to the defaults on any failure.
 */
export async function readSiteLook(learnerProfileId: string): Promise<{ style: SiteStyle; accent: SiteAccent }> {
  try {
    const config = await getProofWebsiteConfig(learnerProfileId);
    if (config) return { style: config.style, accent: config.accent };
  } catch {
    // fall through to the defaults
  }
  return { style: DEFAULT_SITE_STYLE, accent: DEFAULT_SITE_ACCENT };
}

/** Saves the style and accent into the website design, keeping everything else. Fails soft: returns false instead of throwing. */
export async function saveSiteLook(learnerProfileId: string, look: { style?: unknown; accent?: unknown }): Promise<boolean> {
  if (look.style === undefined && look.accent === undefined) return true;
  try {
    const current = (await getProofWebsiteConfig(learnerProfileId)) ?? defaultProofWebsiteConfig();
    await saveProofWebsiteConfig({
      learnerProfileId,
      config: {
        ...current,
        style: normalizeSiteStyle(look.style, current.style),
        accent: normalizeSiteAccent(look.accent, current.accent),
      },
    });
    return true;
  } catch (error) {
    console.error("[proof/site] style save failed", error instanceof Error ? error.message : error);
    return false;
  }
}

/** Normalises a LinkedIn address. Returns null for empty input, "INVALID" for anything that is not linkedin.com over http(s). */
export function normalizeLinkedinUrl(input: string | null | undefined): string | null | "INVALID" {
  const value = input?.trim();
  if (!value) return null;
  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "INVALID";
    const host = parsed.hostname.toLowerCase();
    if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return "INVALID";
    parsed.protocol = "https:";
    return parsed.toString();
  } catch {
    return "INVALID";
  }
}

export async function loadLatestCompletedMap(learnerProfileId: string): Promise<CareerMapRecord | null> {
  const record = await getLatestCareerMapForProfile(learnerProfileId);
  if (!record || record.status !== "completed" || !record.map) return null;
  return record;
}

export async function buildProofSiteState(profile: UserProfile): Promise<ProofSiteState> {
  const [site, mapRecord, look] = await Promise.all([getProofSite(profile.id), loadLatestCompletedMap(profile.id), readSiteLook(profile.id)]);
  return {
    ...look,
    site,
    profile: { handle: profile.handle, name: profile.name, published: Boolean(profile.published) },
    map: mapRecord ? toCareerMapView(mapRecord) : null,
    siteLive: site ? await isProofSiteLive({ site, profilePublished: Boolean(profile.published) }) : false,
  };
}

/** Drops the cached public page so a save or unpublish shows at once. Best effort outside a Next request. */
export async function revalidatePublicProfile(handles: Array<string | null | undefined>) {
  try {
    const { revalidatePath } = await import("next/cache");
    for (const handle of new Set(handles.filter((value): value is string => Boolean(value)))) {
      revalidatePath(`/u/${handle}`);
    }
  } catch {
    // Not inside a Next.js request (tests, scripts). The page revalidates on its own timer.
  }
}
