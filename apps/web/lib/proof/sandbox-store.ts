import "server-only";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { normalizeSandboxApp, type SandboxApp } from "@/lib/proof/sandbox-templates";

/**
 * Persists a learner's published sandbox proof app without a DB migration (same zero-migration
 * pattern as proof-tool-store.ts):
 *  - memory mode (tests / local): in-memory Map keyed by learnerProfileId
 *  - supabase mode: latest completed `agent_jobs` row with type = "proof_sandbox.app".
 *    Unpublishing writes a newer row with `{ removed: true }`.
 *
 * Everything read back goes through `normalizeSandboxApp`, so a tampered row can never render.
 */

const SANDBOX_JOB_TYPE = "proof_sandbox.app";
const memoryApps = new Map<string, SandboxApp | null>();

function persistenceMode(): "memory" | "supabase" {
  const explicit = process.env.PERSISTENCE_MODE?.toLowerCase();
  if (explicit === "supabase" || explicit === "memory") return explicit;
  if (explicit) throw new Error("PERSISTENCE_MODE_INVALID");
  const hasSupabaseCreds = Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY),
  );
  return hasSupabaseCreds ? "supabase" : "memory";
}

export function resetSandboxStoreForTests(): void {
  memoryApps.clear();
}

/** The learner's published sandbox app, or null when none is live. Safe to call from /u/[handle]. */
export async function getPublishedSandboxApp(learnerProfileId: string): Promise<SandboxApp | null> {
  if (!learnerProfileId) return null;
  if (persistenceMode() === "memory") {
    const found = memoryApps.get(learnerProfileId);
    return found ? { ...found } : null;
  }
  try {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from("agent_jobs")
      .select("payload")
      .eq("learner_profile_id", learnerProfileId)
      .eq("type", SANDBOX_JOB_TYPE)
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(1);
    if (error) {
      console.error("[proof-sandbox] read failed", error.message);
      return null;
    }
    const row = Array.isArray(data) ? data[0] : null;
    const payload = row ? (row as { payload?: Record<string, unknown> }).payload : null;
    if (!payload || payload.removed === true) return null;
    return normalizeSandboxApp(payload);
  } catch (error) {
    console.error("[proof-sandbox] read exception", error instanceof Error ? error.message : error);
    return null;
  }
}

export async function publishSandboxApp(input: { learnerProfileId: string; app: SandboxApp }): Promise<SandboxApp> {
  const normalized = normalizeSandboxApp(input.app);
  if (!normalized) throw new Error("SANDBOX_APP_INVALID");
  const app: SandboxApp = { ...normalized, updatedAt: new Date().toISOString() };
  if (persistenceMode() === "memory") {
    memoryApps.set(input.learnerProfileId, app);
    return { ...app };
  }
  const supabase = getSupabaseAdminClient();
  const { error } = await supabase.from("agent_jobs").insert({
    learner_profile_id: input.learnerProfileId,
    project_id: null,
    type: SANDBOX_JOB_TYPE,
    payload: app,
    status: "completed",
    attempts: 0,
    max_attempts: 1,
  });
  if (error) throw new Error(`SANDBOX_APP_SAVE_FAILED:${error.message}`);
  return app;
}

export async function unpublishSandboxApp(learnerProfileId: string): Promise<void> {
  if (persistenceMode() === "memory") {
    memoryApps.set(learnerProfileId, null);
    return;
  }
  const supabase = getSupabaseAdminClient();
  const { error } = await supabase.from("agent_jobs").insert({
    learner_profile_id: learnerProfileId,
    project_id: null,
    type: SANDBOX_JOB_TYPE,
    payload: { removed: true, updatedAt: new Date().toISOString() },
    status: "completed",
    attempts: 0,
    max_attempts: 1,
  });
  if (error) throw new Error(`SANDBOX_APP_SAVE_FAILED:${error.message}`);
}
