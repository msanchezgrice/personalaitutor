import "server-only";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { normalizeSandboxApp, type SandboxApp } from "@/lib/proof/sandbox-templates";

/**
 * Persists a learner's published sandbox proof app without a DB migration (same zero-migration
 * pattern as proof-tool-store.ts):
 *  - memory mode (only when PERSISTENCE_MODE=memory, e.g. tests): in-memory Maps keyed by learnerProfileId
 *  - supabase mode: latest completed `agent_jobs` row with type = "proof_sandbox.app".
 *    Unpublishing writes a newer row with `{ removed: true }`.
 *  - neither configured: fail closed like the core stores. Writes throw PERSISTENCE_MODE_REQUIRED;
 *    reads return null / [] so public pages never crash (and never silently use a per-lambda memory store).
 *
 * Everything read back goes through `normalizeSandboxApp`, so a tampered row can never render.
 */

const SANDBOX_JOB_TYPE = "proof_sandbox.app";
/** Learner-saved snapshots (version history). Same zero-migration pattern, status "completed". */
const SANDBOX_VERSION_JOB_TYPE = "proof_sandbox.version";
const VERSION_LABEL_MAX = 80;
const MEMORY_VERSION_CAP = 50;
const memoryApps = new Map<string, SandboxApp | null>();
/** Memory mode: every publish (newest last) and every saved snapshot, per learner. */
const memoryPublishHistory = new Map<string, SandboxVersion[]>();
const memoryVersions = new Map<string, SandboxVersion[]>();
let memoryVersionSeq = 0;

export type SandboxVersion = {
  id: string;
  /** "saved" = learner snapshot; "published" = a past publish to /u/[handle]. */
  kind: "saved" | "published";
  label: string;
  app: SandboxApp;
  createdAt: string;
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

/** Reads degrade to "nothing stored" when persistence isn't configured; writes still throw. */
function readMode(): "memory" | "supabase" | null {
  try {
    return persistenceMode();
  } catch (error) {
    console.error("[proof-sandbox] persistence not configured", error instanceof Error ? error.message : error);
    return null;
  }
}

export function resetSandboxStoreForTests(): void {
  memoryApps.clear();
  memoryPublishHistory.clear();
  memoryVersions.clear();
  memoryVersionSeq = 0;
  memoryAiUse.clear();
  processAiUse.clear();
}

function cleanLabel(value: unknown, fallback: string): string {
  const text = typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim() : "";
  return (text || fallback).slice(0, VERSION_LABEL_MAX);
}

function pushMemory(map: Map<string, SandboxVersion[]>, learnerProfileId: string, version: SandboxVersion): void {
  const list = map.get(learnerProfileId) ?? [];
  list.push(version);
  map.set(learnerProfileId, list.slice(-MEMORY_VERSION_CAP));
}

/** The learner's published sandbox app, or null when none is live. Safe to call from /u/[handle]. */
export async function getPublishedSandboxApp(learnerProfileId: string): Promise<SandboxApp | null> {
  if (!learnerProfileId) return null;
  const mode = readMode();
  if (!mode) return null;
  if (mode === "memory") {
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
    memoryVersionSeq += 1;
    pushMemory(memoryPublishHistory, input.learnerProfileId, {
      id: `mem-pub-${memoryVersionSeq}`,
      kind: "published",
      label: cleanLabel(`Published: ${app.title}`, "Published"),
      app: { ...app },
      createdAt: app.updatedAt ?? new Date().toISOString(),
    });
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


/**
 * Saves a snapshot of the learner's current app to their version history (does not publish it).
 * The app is normalized first, so unsafe code can never be stored.
 */
export async function saveSandboxVersion(input: { learnerProfileId: string; app: SandboxApp; label?: string }): Promise<SandboxVersion> {
  const normalized = normalizeSandboxApp(input.app);
  if (!normalized) throw new Error("SANDBOX_APP_INVALID");
  const createdAt = new Date().toISOString();
  const app: SandboxApp = { ...normalized, updatedAt: createdAt };
  const label = cleanLabel(input.label, `Saved: ${app.title}`);
  if (persistenceMode() === "memory") {
    memoryVersionSeq += 1;
    const version: SandboxVersion = { id: `mem-ver-${memoryVersionSeq}`, kind: "saved", label, app: { ...app }, createdAt };
    pushMemory(memoryVersions, input.learnerProfileId, version);
    return { ...version, app: { ...app } };
  }
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("agent_jobs")
    .insert({
      learner_profile_id: input.learnerProfileId,
      project_id: null,
      type: SANDBOX_VERSION_JOB_TYPE,
      payload: { app, label },
      status: "completed",
      attempts: 0,
      max_attempts: 1,
    })
    .select("id, created_at")
    .limit(1);
  if (error) throw new Error(`SANDBOX_VERSION_SAVE_FAILED:${error.message}`);
  const row = Array.isArray(data) ? (data[0] as { id?: unknown; created_at?: unknown } | undefined) : undefined;
  return {
    id: row?.id ? String(row.id) : `ver-${createdAt}`,
    kind: "saved",
    label,
    app,
    createdAt: typeof row?.created_at === "string" ? row.created_at : createdAt,
  };
}

/**
 * The learner's version history, newest first: saved snapshots plus past publishes
 * (`proof_sandbox.app` rows, skipping unpublish markers). Every app goes through `normalizeSandboxApp`,
 * so a tampered row is dropped instead of rendered.
 */
export async function listSandboxVersions(learnerProfileId: string, limit = 12): Promise<SandboxVersion[]> {
  if (!learnerProfileId) return [];
  const max = Math.max(1, Math.min(50, Math.floor(limit) || 12));
  const mode = readMode();
  if (!mode) return [];
  if (mode === "memory") {
    const all = [...(memoryVersions.get(learnerProfileId) ?? []), ...(memoryPublishHistory.get(learnerProfileId) ?? [])];
    return all
      .map((v, index) => ({ v, index }))
      .sort((a, b) => (a.v.createdAt === b.v.createdAt ? b.index - a.index : a.v.createdAt < b.v.createdAt ? 1 : -1))
      .slice(0, max)
      .map(({ v }) => ({ ...v, app: { ...v.app } }));
  }
  try {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from("agent_jobs")
      .select("id, type, payload, created_at")
      .eq("learner_profile_id", learnerProfileId)
      .in("type", [SANDBOX_VERSION_JOB_TYPE, SANDBOX_JOB_TYPE])
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(max * 2 + 4);
    if (error) {
      console.error("[proof-sandbox] versions read failed", error.message);
      return [];
    }
    const versions: SandboxVersion[] = [];
    for (const raw of Array.isArray(data) ? data : []) {
      const row = raw as { id?: unknown; type?: unknown; payload?: Record<string, unknown> | null; created_at?: unknown };
      const payload = row.payload;
      if (!payload || payload.removed === true) continue;
      const createdAt = typeof row.created_at === "string" ? row.created_at : "";
      if (row.type === SANDBOX_VERSION_JOB_TYPE) {
        const app = normalizeSandboxApp(payload.app);
        if (!app) continue;
        versions.push({ id: String(row.id ?? createdAt), kind: "saved", label: cleanLabel(payload.label, `Saved: ${app.title}`), app, createdAt });
      } else {
        const app = normalizeSandboxApp(payload);
        if (!app) continue;
        versions.push({ id: String(row.id ?? createdAt), kind: "published", label: cleanLabel(`Published: ${app.title}`, "Published"), app, createdAt });
      }
      if (versions.length >= max) break;
    }
    return versions;
  } catch (error) {
    console.error("[proof-sandbox] versions read exception", error instanceof Error ? error.message : error);
    return [];
  }
}

/* ------------------------------------------------------------------ */
/* AI generation budget (per learner)                                  */
/* ------------------------------------------------------------------ */

const SANDBOX_AI_USE_JOB_TYPE = "proof_sandbox.ai_use";
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
export const SANDBOX_AI_LIMITS = { perHour: 20, perDay: 60 } as const;

/** Memory-mode durable log (tests / local). */
const memoryAiUse = new Map<string, number[]>();
/** First layer in every mode: a per-instance sliding window, so a DB outage can't uncap spend. */
const processAiUse = new Map<string, number[]>();

export type SandboxAiBudget =
  | { ok: true; remainingHour: number; remainingDay: number }
  | { ok: false; scope: "hour" | "day"; retryAfterSeconds: number };

function windowCheck(stamps: number[], now: number): SandboxAiBudget {
  const day = stamps.filter((t) => now - t < DAY_MS);
  const hour = day.filter((t) => now - t < HOUR_MS);
  if (day.length >= SANDBOX_AI_LIMITS.perDay) {
    const oldest = Math.min(...day);
    return { ok: false, scope: "day", retryAfterSeconds: Math.max(60, Math.ceil((oldest + DAY_MS - now) / 1000)) };
  }
  if (hour.length >= SANDBOX_AI_LIMITS.perHour) {
    const oldest = Math.min(...hour);
    return { ok: false, scope: "hour", retryAfterSeconds: Math.max(60, Math.ceil((oldest + HOUR_MS - now) / 1000)) };
  }
  return { ok: true, remainingHour: SANDBOX_AI_LIMITS.perHour - hour.length - 1, remainingDay: SANDBOX_AI_LIMITS.perDay - day.length - 1 };
}

/**
 * Reserves one AI generation (create or refine) for the learner, or says when they can try again.
 * Limits: 20 per hour and 60 per day per learnerProfileId. Two layers: an in-process sliding window, and
 * (supabase mode) a durable count of `proof_sandbox.ai_use` rows in `agent_jobs`, so the cap holds across
 * lambdas. The deterministic refiner is not metered.
 */
export async function reserveSandboxAiGeneration(learnerProfileId: string, now = Date.now()): Promise<SandboxAiBudget> {
  const local = (processAiUse.get(learnerProfileId) ?? []).filter((t) => now - t < DAY_MS);
  const localCheck = windowCheck(local, now);
  if (!localCheck.ok) return localCheck;

  const mode = readMode();
  let durable: SandboxAiBudget = localCheck;
  if (mode === "memory") {
    const stamps = (memoryAiUse.get(learnerProfileId) ?? []).filter((t) => now - t < DAY_MS);
    durable = windowCheck(stamps, now);
    if (durable.ok) memoryAiUse.set(learnerProfileId, [...stamps, now]);
  } else if (mode === "supabase") {
    try {
      const supabase = getSupabaseAdminClient();
      const { data, error } = await supabase
        .from("agent_jobs")
        .select("created_at")
        .eq("learner_profile_id", learnerProfileId)
        .eq("type", SANDBOX_AI_USE_JOB_TYPE)
        .eq("status", "completed")
        .gte("created_at", new Date(now - DAY_MS).toISOString())
        .order("created_at", { ascending: false })
        .limit(SANDBOX_AI_LIMITS.perDay + 1);
      if (error) throw new Error(error.message);
      const stamps = (Array.isArray(data) ? data : [])
        .map((row) => Date.parse(String((row as { created_at?: unknown }).created_at ?? "")))
        .filter((t) => Number.isFinite(t));
      durable = windowCheck(stamps, now);
      if (durable.ok) {
        const { error: insertError } = await supabase.from("agent_jobs").insert({
          learner_profile_id: learnerProfileId,
          project_id: null,
          type: SANDBOX_AI_USE_JOB_TYPE,
          payload: { at: new Date(now).toISOString() },
          status: "completed",
          attempts: 0,
          max_attempts: 1,
        });
        if (insertError) console.error("[proof-sandbox] ai budget write failed", insertError.message);
      }
    } catch (error) {
      // Durable layer unavailable: the in-process window above still applies.
      console.error("[proof-sandbox] ai budget read failed", error instanceof Error ? error.message : error);
    }
  }
  if (!durable.ok) return durable;
  processAiUse.set(learnerProfileId, [...local, now]);
  return durable;
}
