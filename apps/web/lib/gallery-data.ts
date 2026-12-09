import "server-only";
import type { ProofSite } from "@aitutor/shared";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { getProofSite } from "@/lib/proof/site-store";
import { isProofSiteLive } from "@/lib/proof/site-publication";
import { getLearnerSitesDomain } from "@/lib/learner-sites";
import { buildGalleryEntries, isGalleryCandidate, type GalleryEntry, type GalleryProfile, type GalleryRow } from "@/lib/gallery";

/**
 * Data for /gallery. Published profiles are read the way the talent list
 * reads them (learner_profiles, newest first, 200 at most); each eligible one
 * is then checked with the same proof-site reads /u/{handle} uses
 * (getProofSite + isProofSiteLive), so the gallery lists exactly the sites
 * visitors can open. Any read failure leaves that learner out: the page never
 * shows a guess.
 */

/** Profiles whose proof site is checked per request (two small reads each). */
const CANDIDATE_LIMIT = 60;

export type GalleryDeps = {
  listPublishedProfiles: () => Promise<GalleryProfile[]>;
  getProofSite: (learnerProfileId: string) => Promise<ProofSite | null>;
  isProofSiteLive: (input: { site: Pick<ProofSite, "learnerProfileId" | "createdAt">; profilePublished: boolean }) => Promise<boolean>;
  domain: string;
};

function persistenceMode(): "memory" | "supabase" {
  const explicit = process.env.PERSISTENCE_MODE?.toLowerCase();
  if (explicit === "supabase" || explicit === "memory") return explicit;
  if (explicit) throw new Error("PERSISTENCE_MODE_INVALID");
  const hasSupabaseCreds = Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY),
  );
  if (hasSupabaseCreds) return "supabase";
  throw new Error("PERSISTENCE_MODE_REQUIRED");
}

async function listPublishedProfiles(): Promise<GalleryProfile[]> {
  // The in-memory store (tests, local dev) has no list of learners; it lists nothing rather than seeded examples.
  if (persistenceMode() === "memory") return [];
  const { data, error } = await getSupabaseAdminClient()
    .from("learner_profiles")
    .select("id,handle,full_name,published,updated_at")
    .eq("published", true)
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`GALLERY_PROFILES_READ_FAILED:${error.message}`);
  return (data ?? []).map((row) => ({
    learnerProfileId: String(row.id),
    handle: typeof row.handle === "string" ? row.handle : "",
    name: typeof row.full_name === "string" ? row.full_name : "",
    published: row.published === true,
  }));
}

const defaultDeps = (): GalleryDeps => ({
  listPublishedProfiles,
  getProofSite,
  isProofSiteLive,
  domain: getLearnerSitesDomain(),
});

export async function listGallerySites(deps: GalleryDeps = defaultDeps()): Promise<GalleryEntry[]> {
  let profiles: GalleryProfile[];
  try {
    profiles = await deps.listPublishedProfiles();
  } catch (error) {
    console.error("[gallery] profile read failed", error instanceof Error ? error.message : error);
    return [];
  }

  const candidates = profiles.filter(isGalleryCandidate).slice(0, CANDIDATE_LIMIT);
  const rows: GalleryRow[] = await Promise.all(
    candidates.map(async (profile): Promise<GalleryRow> => {
      try {
        const site = await deps.getProofSite(profile.learnerProfileId);
        if (!site) return { profile, site: null, live: false };
        const live = await deps.isProofSiteLive({ site, profilePublished: profile.published });
        return { profile, site, live };
      } catch (error) {
        console.error("[gallery] proof site read failed", error instanceof Error ? error.message : error);
        return { profile, site: null, live: false };
      }
    }),
  );

  return buildGalleryEntries(rows, { domain: deps.domain });
}
