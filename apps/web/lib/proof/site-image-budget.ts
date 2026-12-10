import "server-only";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/**
 * Per-learner cap on generated proof-site pictures, in two layers:
 *  - an in-process sliding window, reserved before anything is awaited, so
 *    parallel requests on one instance cannot pass together;
 *  - a durable log of `proof_site.image_use` rows in `agent_jobs` (supabase
 *    mode), so the cap holds across serverless instances. The row is written
 *    first and counted after: when the count (own row included) is over the
 *    limit the row is removed and the request refused. Parallel requests can
 *    therefore refuse each other, but can never pass together. Memory mode
 *    keeps the durable log in a Map (tests / local).
 *
 * If the durable layer cannot be read or written the reservation fails
 * (SITE_IMAGE_BUDGET_UNAVAILABLE): a paid call is never made uncounted.
 * A reservation can be given back with `refundSiteImageGeneration` when the
 * picture was never drawn.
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

export type SiteImageReservation = { learnerProfileId: string; at: number; rowId: string | null };

export type SiteImageBudget =
  | { ok: true; remainingHour: number; remainingDay: number; reservation: SiteImageReservation }
  | { ok: false; scope: "hour" | "day"; retryAfterSeconds: number };

type Refusal = Extract<SiteImageBudget, { ok: false }>;
type WindowResult = { ok: true; remainingHour: number; remainingDay: number } | Refusal;

export const SITE_IMAGE_BUDGET_UNAVAILABLE = "SITE_IMAGE_BUDGET_UNAVAILABLE";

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

/** `stamps` are the uses already counted (the one being asked for is not among them). */
function windowCheck(stamps: number[], now: number, limits: { perHour: number; perDay: number }): WindowResult {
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

function dropStamp(map: Map<string, number[]>, learnerProfileId: string, at: number): void {
  const stamps = map.get(learnerProfileId);
  if (!stamps) return;
  const index = stamps.indexOf(at);
  if (index >= 0) stamps.splice(index, 1);
  if (!stamps.length) map.delete(learnerProfileId);
}

/** Two parallel requests refused each other: nothing is used up, so a short wait is enough. */
const CONTENDED: Refusal = { ok: false, scope: "hour", retryAfterSeconds: 60 };

async function reserveDurable(
  learnerProfileId: string,
  now: number,
  limits: { perHour: number; perDay: number },
): Promise<{ result: WindowResult; rowId: string | null }> {
  const supabase = getSupabaseAdminClient();
  const { data: inserted, error: insertError } = await supabase
    .from("agent_jobs")
    .insert({
      learner_profile_id: learnerProfileId,
      project_id: null,
      type: SITE_IMAGE_USE_JOB_TYPE,
      payload: { at: new Date(now).toISOString() },
      status: "completed",
      attempts: 0,
      max_attempts: 1,
    })
    .select("id")
    .single();
  const rowId = typeof (inserted as { id?: unknown } | null)?.id === "string" ? (inserted as { id: string }).id : null;
  if (insertError || !rowId) throw new Error(insertError?.message ?? "no row id");

  try {
    const { data, error } = await supabase
      .from("agent_jobs")
      .select("id, created_at")
      .eq("learner_profile_id", learnerProfileId)
      .eq("type", SITE_IMAGE_USE_JOB_TYPE)
      .eq("status", "completed")
      .gte("created_at", new Date(now - DAY_MS).toISOString())
      .order("created_at", { ascending: false })
      .limit(limits.perDay + 50);
    if (error) throw new Error(error.message);
    const others = (Array.isArray(data) ? data : [])
      .filter((row) => (row as { id?: unknown }).id !== rowId)
      .map((row) => Date.parse(String((row as { created_at?: unknown }).created_at ?? "")))
      .filter((t) => Number.isFinite(t));
    const result = windowCheck(others, now, limits);
    if (!result.ok) {
      await supabase.from("agent_jobs").delete().eq("id", rowId);
      return { result, rowId: null };
    }
    return { result, rowId };
  } catch (error) {
    await supabase.from("agent_jobs").delete().eq("id", rowId).then(
      () => undefined,
      () => undefined,
    );
    throw error;
  }
}

/**
 * Reserves one picture for the learner, or says when they can try again.
 * Throws SITE_IMAGE_BUDGET_UNAVAILABLE when the durable log cannot be used.
 */
export async function reserveSiteImageGeneration(learnerProfileId: string, now = Date.now()): Promise<SiteImageBudget> {
  const limits = siteImageLimits();
  const local = (processUse.get(learnerProfileId) ?? []).filter((t) => now - t < DAY_MS);
  const localCheck = windowCheck(local, now, limits);
  if (!localCheck.ok) return localCheck;
  // Reserved before the first await: a parallel request on this instance already sees it.
  processUse.set(learnerProfileId, [...local, now]);

  const mode = readMode();
  let durable: WindowResult = localCheck;
  let rowId: string | null = null;
  try {
    if (mode === "memory") {
      const stamps = (memoryUse.get(learnerProfileId) ?? []).filter((t) => now - t < DAY_MS);
      durable = windowCheck(stamps, now, limits);
      if (durable.ok) memoryUse.set(learnerProfileId, [...stamps, now]);
    } else if (mode === "supabase") {
      const reserved = await reserveDurable(learnerProfileId, now, limits);
      durable = reserved.result;
      rowId = reserved.rowId;
    }
  } catch (error) {
    dropStamp(processUse, learnerProfileId, now);
    console.error("[proof-site-image] budget unavailable", error instanceof Error ? error.message.slice(0, 200) : error);
    throw new Error(SITE_IMAGE_BUDGET_UNAVAILABLE);
  }
  if (!durable.ok) {
    dropStamp(processUse, learnerProfileId, now);
    return durable;
  }
  return { ...durable, reservation: { learnerProfileId, at: now, rowId } };
}

/** Gives a reservation back (the picture was never drawn). Safe to call once per reservation; never throws. */
export async function refundSiteImageGeneration(reservation: SiteImageReservation): Promise<void> {
  dropStamp(processUse, reservation.learnerProfileId, reservation.at);
  dropStamp(memoryUse, reservation.learnerProfileId, reservation.at);
  if (!reservation.rowId) return;
  try {
    const { error } = await getSupabaseAdminClient().from("agent_jobs").delete().eq("id", reservation.rowId).eq("type", SITE_IMAGE_USE_JOB_TYPE);
    if (error) console.error("[proof-site-image] refund failed", error.message.slice(0, 200));
  } catch (error) {
    console.error("[proof-site-image] refund failed", error instanceof Error ? error.message.slice(0, 200) : error);
  }
}
