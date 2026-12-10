import "server-only";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/**
 * Per-learner cap on generated proof-site pictures, the same two-layer
 * mechanism as the sandbox AI cap (sandbox-store.ts reserveSandboxAiGeneration):
 *  - an in-process sliding window, so a database outage can never uncap spend;
 *  - a durable count of `proof_site.image_use` rows in `agent_jobs` (supabase
 *    mode), so the cap holds across serverless instances. Memory mode keeps
 *    the durable log in a Map (tests / local).
 *
 * Defaults: 4 per hour and 12 per day. Override with PROOF_SITE_IMAGE_PER_HOUR
 * and PROOF_SITE_IMAGE_PER_DAY (whole numbers, 1 to 500).
 */

export const SITE_IMAGE_USE_JOB_TYPE = "proof_site.image_use";
export const SITE_IMAGE_DEFAULT_LIMITS = { perHour: 4, perDay: 12 } as const;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const memoryUse = new Map<string, number[]>();
const processUse = new Map<string, number[]>();

export type SiteImageBudget =
  | { ok: true; remainingHour: number; remainingDay: number }
  | { ok: false; scope: "hour" | "day"; retryAfterSeconds: number };

function limitFromEnv(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw || !/^\d+$/.test(raw)) return fallback;
  const value = Number(raw);
  return value >= 1 && value <= 500 ? value : fallback;
}

export function siteImageLimits(): { perHour: number; perDay: number } {
  return {
    perHour: limitFromEnv("PROOF_SITE_IMAGE_PER_HOUR", SITE_IMAGE_DEFAULT_LIMITS.perHour),
    perDay: limitFromEnv("PROOF_SITE_IMAGE_PER_DAY", SITE_IMAGE_DEFAULT_LIMITS.perDay),
  };
}

function readMode(): "memory" | "supabase" | null {
  const explicit = process.env.PERSISTENCE_MODE?.toLowerCase();
  if (explicit === "memory" || explicit === "supabase") return explicit;
  const hasSupabaseCreds = Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) && (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY),
  );
  return hasSupabaseCreds ? "supabase" : null;
}

export function resetSiteImageBudgetForTests(): void {
  memoryUse.clear();
  processUse.clear();
}

function windowCheck(stamps: number[], now: number, limits: { perHour: number; perDay: number }): SiteImageBudget {
  const day = stamps.filter((t) => now - t < DAY_MS);
  const hour = day.filter((t) => now - t < HOUR_MS);
  if (day.length >= limits.perDay) {
    const oldest = Math.min(...day);
    return { ok: false, scope: "day", retryAfterSeconds: Math.max(60, Math.ceil((oldest + DAY_MS - now) / 1000)) };
  }
  if (hour.length >= limits.perHour) {
    const oldest = Math.min(...hour);
    return { ok: false, scope: "hour", retryAfterSeconds: Math.max(60, Math.ceil((oldest + HOUR_MS - now) / 1000)) };
  }
  return { ok: true, remainingHour: limits.perHour - hour.length - 1, remainingDay: limits.perDay - day.length - 1 };
}

/** Reserves one picture for the learner, or says when they can try again. */
export async function reserveSiteImageGeneration(learnerProfileId: string, now = Date.now()): Promise<SiteImageBudget> {
  const limits = siteImageLimits();
  const local = (processUse.get(learnerProfileId) ?? []).filter((t) => now - t < DAY_MS);
  const localCheck = windowCheck(local, now, limits);
  if (!localCheck.ok) return localCheck;

  const mode = readMode();
  let durable: SiteImageBudget = localCheck;
  if (mode === "memory") {
    const stamps = (memoryUse.get(learnerProfileId) ?? []).filter((t) => now - t < DAY_MS);
    durable = windowCheck(stamps, now, limits);
    if (durable.ok) memoryUse.set(learnerProfileId, [...stamps, now]);
  } else if (mode === "supabase") {
    try {
      const supabase = getSupabaseAdminClient();
      const { data, error } = await supabase
        .from("agent_jobs")
        .select("created_at")
        .eq("learner_profile_id", learnerProfileId)
        .eq("type", SITE_IMAGE_USE_JOB_TYPE)
        .eq("status", "completed")
        .gte("created_at", new Date(now - DAY_MS).toISOString())
        .order("created_at", { ascending: false })
        .limit(limits.perDay + 1);
      if (error) throw new Error(error.message);
      const stamps = (Array.isArray(data) ? data : [])
        .map((row) => Date.parse(String((row as { created_at?: unknown }).created_at ?? "")))
        .filter((t) => Number.isFinite(t));
      durable = windowCheck(stamps, now, limits);
      if (durable.ok) {
        const { error: insertError } = await supabase.from("agent_jobs").insert({
          learner_profile_id: learnerProfileId,
          project_id: null,
          type: SITE_IMAGE_USE_JOB_TYPE,
          payload: { at: new Date(now).toISOString() },
          status: "completed",
          attempts: 0,
          max_attempts: 1,
        });
        if (insertError) console.error("[proof-site-image] budget write failed", insertError.message);
      }
    } catch (error) {
      // Durable layer unavailable: the in-process window above still applies.
      console.error("[proof-site-image] budget read failed", error instanceof Error ? error.message : error);
    }
  }
  if (!durable.ok) return durable;
  processUse.set(learnerProfileId, [...local, now]);
  return durable;
}
