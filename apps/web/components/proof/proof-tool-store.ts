import "server-only";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { isProofToolTemplateId, type ProofToolConfig } from "@/components/proof/proof-tool-templates";

/**
 * Persists a learner's interactive proof tool configuration without requiring
 * a breaking DB migration:
 *  - memory mode (tests / local): in-memory Map keyed by learnerProfileId
 *  - supabase mode (production): latest completed row in `agent_jobs` with
 *    type = "proof_tool.config" (same zero-migration pattern as site-publication.ts)
 */

const PROOF_TOOL_JOB_TYPE = "proof_tool.config";

const memoryToolConfigs = new Map<string, ProofToolConfig>();

function persistenceMode(): "memory" | "supabase" {
  const explicit = process.env.PERSISTENCE_MODE?.toLowerCase();
  if (explicit === "supabase" || explicit === "memory") return explicit;
  if (explicit) throw new Error("PERSISTENCE_MODE_INVALID");
  const hasSupabaseCreds = Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY),
  );
  if (hasSupabaseCreds) return "supabase";
  return "memory";
}

function normalizeConfig(raw: unknown): ProofToolConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (!isProofToolTemplateId(obj.templateId)) return null;
  const title = typeof obj.title === "string" && obj.title.trim() ? obj.title.trim().slice(0, 100) : undefined;
  const scenarioNote =
    typeof obj.scenarioNote === "string" && obj.scenarioNote.trim()
      ? obj.scenarioNote.trim().slice(0, 400)
      : undefined;
  const customSampleCsv =
    typeof obj.customSampleCsv === "string" && obj.customSampleCsv.trim()
      ? obj.customSampleCsv.trim().slice(0, 15000)
      : null;
  return {
    templateId: obj.templateId,
    ...(title ? { title } : {}),
    ...(scenarioNote ? { scenarioNote } : {}),
    ...(customSampleCsv ? { customSampleCsv } : { customSampleCsv: null }),
  };
}

export function resetProofToolStoreForTests(): void {
  memoryToolConfigs.clear();
}

export async function getProofToolConfig(learnerProfileId: string): Promise<ProofToolConfig | null> {
  if (!learnerProfileId) return null;

  if (persistenceMode() === "memory") {
    const found = memoryToolConfigs.get(learnerProfileId);
    return found ? { ...found } : null;
  }

  try {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from("agent_jobs")
      .select("payload")
      .eq("learner_profile_id", learnerProfileId)
      .eq("type", PROOF_TOOL_JOB_TYPE)
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(1);

    if (error) {
      console.error("[proof-tool] config read failed", error.message);
      return null;
    }
    const row = Array.isArray(data) ? data[0] : null;
    return row ? normalizeConfig((row as { payload?: unknown }).payload) : null;
  } catch (error) {
    console.error("[proof-tool] config read exception", error instanceof Error ? error.message : error);
    return null;
  }
}

export async function saveProofToolConfig(input: {
  learnerProfileId: string;
  config: ProofToolConfig;
}): Promise<ProofToolConfig> {
  const normalized = normalizeConfig(input.config);
  if (!normalized) {
    throw new Error("PROOF_TOOL_CONFIG_INVALID");
  }

  if (persistenceMode() === "memory") {
    memoryToolConfigs.set(input.learnerProfileId, normalized);
    return { ...normalized };
  }

  const supabase = getSupabaseAdminClient();
  const { error } = await supabase.from("agent_jobs").insert({
    learner_profile_id: input.learnerProfileId,
    project_id: null,
    type: PROOF_TOOL_JOB_TYPE,
    payload: {
      ...normalized,
      updatedAt: new Date().toISOString(),
    },
    status: "completed",
    attempts: 0,
    max_attempts: 1,
  });

  if (error) {
    throw new Error(`PROOF_TOOL_CONFIG_SAVE_FAILED:${error.message}`);
  }
  return normalized;
}
