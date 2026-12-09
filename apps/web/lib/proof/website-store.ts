import "server-only";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { normalizeProofWebsiteConfig, type ProofWebsiteConfig } from "@/lib/proof/website-config";

/**
 * Persists a learner's proof website design (theme, hero, case studies,
 * section toggles) without a DB migration, the same zero-migration pattern as
 * sandbox-store.ts and proof-tool-store.ts:
 *  - memory mode (PERSISTENCE_MODE=memory: tests / local): in-memory Map keyed by learnerProfileId
 *  - no explicit mode and no Supabase credentials: fail closed (reads return null, saves throw)
 *  - supabase mode: latest completed `agent_jobs` row with type = "proof_site.website".
 *    Every save inserts a new row, so older designs stay as history; existing
 *    `proof_sites` / `learner_profiles` rows are never touched.
 *
 * Everything read back goes through `normalizeProofWebsiteConfig`.
 */

export const PROOF_WEBSITE_JOB_TYPE = "proof_site.website";
const memoryConfigs = new Map<string, ProofWebsiteConfig>();

function persistenceMode(): "memory" | "supabase" {
  const explicit = process.env.PERSISTENCE_MODE?.toLowerCase();
  if (explicit === "supabase" || explicit === "memory") return explicit;
  if (explicit) throw new Error("PERSISTENCE_MODE_INVALID");
  const hasSupabaseCreds = Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY),
  );
  // Fail closed like the core stores: never silently keep designs in a lambda's memory in production.
  if (hasSupabaseCreds) return "supabase";
  throw new Error("PERSISTENCE_MODE_REQUIRED");
}

export function resetProofWebsiteStoreForTests(): void {
  memoryConfigs.clear();
}

/** The learner's saved website design, or null when they never saved one. Never throws. */
export async function getProofWebsiteConfig(learnerProfileId: string): Promise<ProofWebsiteConfig | null> {
  if (!learnerProfileId) return null;
  let mode: "memory" | "supabase";
  try {
    mode = persistenceMode();
  } catch (error) {
    console.error("[proof-website] read skipped", error instanceof Error ? error.message : error);
    return null;
  }
  if (mode === "memory") {
    const found = memoryConfigs.get(learnerProfileId);
    return found ? normalizeProofWebsiteConfig(found) : null;
  }
  try {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from("agent_jobs")
      .select("payload")
      .eq("learner_profile_id", learnerProfileId)
      .eq("type", PROOF_WEBSITE_JOB_TYPE)
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(1);
    if (error) {
      console.error("[proof-website] read failed", error.message);
      return null;
    }
    const row = Array.isArray(data) ? data[0] : null;
    const payload = row ? (row as { payload?: unknown }).payload : null;
    if (!payload || typeof payload !== "object") return null;
    return normalizeProofWebsiteConfig(payload);
  } catch (error) {
    console.error("[proof-website] read exception", error instanceof Error ? error.message : error);
    return null;
  }
}

export async function saveProofWebsiteConfig(input: { learnerProfileId: string; config: unknown }): Promise<ProofWebsiteConfig> {
  if (!input.learnerProfileId) throw new Error("PROOF_WEBSITE_SAVE_FAILED:LEARNER_PROFILE_REQUIRED");
  const config: ProofWebsiteConfig = { ...normalizeProofWebsiteConfig(input.config), updatedAt: new Date().toISOString() };
  if (persistenceMode() === "memory") {
    memoryConfigs.set(input.learnerProfileId, config);
    return normalizeProofWebsiteConfig(config);
  }
  const supabase = getSupabaseAdminClient();
  const { error } = await supabase.from("agent_jobs").insert({
    learner_profile_id: input.learnerProfileId,
    project_id: null,
    type: PROOF_WEBSITE_JOB_TYPE,
    payload: config,
    status: "completed",
    attempts: 0,
    max_attempts: 1,
  });
  if (error) throw new Error(`PROOF_WEBSITE_SAVE_FAILED:${error.message}`);
  return config;
}
