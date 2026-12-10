import "server-only";

import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/**
 * Storage for the résumé updater's rate limit: rows in the existing
 * `anonymous_rate_limit_events` table (scope, ip_hash, created_at; RLS on,
 * service role only; migration 20261209193000) under its own scope. A row
 * holds the scope, the hashed client key and the time, never any résumé text.
 *
 * Without Supabase (PERSISTENCE_MODE=memory, local dev, tests) an in-process
 * list stands in; it is per server instance.
 */

export const RESUME_UPDATER_RATE_SCOPE = "resume_updater";

type MemoryRow = { id: string; scope: string; ipHash: string; at: number };
const memoryRows: MemoryRow[] = [];
let memoryId = 0;

export function isRateLimitStoreDurable(): boolean {
  if (process.env.PERSISTENCE_MODE?.trim().toLowerCase() === "memory") return false;
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  return Boolean(url && key);
}

export function resetResumeUpdaterRateStoreForTests(): void {
  memoryRows.length = 0;
  memoryId = 0;
}

function pruneMemory(now: number) {
  const cutoff = now - 2 * 24 * 60 * 60 * 1000;
  while (memoryRows.length && memoryRows[0]!.at < cutoff) memoryRows.shift();
}

/** Records one attempt; returns its id. */
export async function recordRateLimitAttempt(input: { scope: string; ipHash: string; at: Date }): Promise<string> {
  if (!isRateLimitStoreDurable()) {
    pruneMemory(input.at.getTime());
    memoryId += 1;
    const id = `mem-${memoryId}`;
    memoryRows.push({ id, scope: input.scope, ipHash: input.ipHash, at: input.at.getTime() });
    return id;
  }
  const { data, error } = await getSupabaseAdminClient()
    .from("anonymous_rate_limit_events")
    .insert({ scope: input.scope, ip_hash: input.ipHash, created_at: input.at.toISOString() })
    .select("id")
    .single();
  if (error) throw new Error(`RATE_LIMIT_STORE_INSERT_FAILED:${error.message}`);
  return String((data as { id: number | string }).id);
}

/** Attempts in `scope` since `sinceIso`, for one client key or (no key) for everyone. */
export async function countRateLimitAttempts(input: { scope: string; ipHash?: string; sinceIso: string }): Promise<number> {
  if (!isRateLimitStoreDurable()) {
    const since = Date.parse(input.sinceIso);
    return memoryRows.filter((row) => row.scope === input.scope && row.at >= since && (!input.ipHash || row.ipHash === input.ipHash)).length;
  }
  let query = getSupabaseAdminClient()
    .from("anonymous_rate_limit_events")
    .select("id", { count: "exact", head: true })
    .eq("scope", input.scope)
    .gte("created_at", input.sinceIso);
  if (input.ipHash) query = query.eq("ip_hash", input.ipHash);
  const { count, error } = await query;
  if (error) throw new Error(`RATE_LIMIT_STORE_COUNT_FAILED:${error.message}`);
  return count ?? 0;
}

/** Time of the oldest attempt in the window, or null. */
export async function oldestRateLimitAttemptAt(input: { scope: string; ipHash?: string; sinceIso: string }): Promise<string | null> {
  if (!isRateLimitStoreDurable()) {
    const since = Date.parse(input.sinceIso);
    const row = memoryRows.find((entry) => entry.scope === input.scope && entry.at >= since && (!input.ipHash || entry.ipHash === input.ipHash));
    return row ? new Date(row.at).toISOString() : null;
  }
  let query = getSupabaseAdminClient()
    .from("anonymous_rate_limit_events")
    .select("created_at")
    .eq("scope", input.scope)
    .gte("created_at", input.sinceIso)
    .order("created_at", { ascending: true })
    .limit(1);
  if (input.ipHash) query = query.eq("ip_hash", input.ipHash);
  const { data, error } = await query;
  if (error) return null;
  const first = (data as Array<{ created_at: string }> | null)?.[0];
  return first?.created_at ?? null;
}

/** Removes a refused attempt so retrying after a 429 does not extend the wait. */
export async function deleteRateLimitAttempt(id: string): Promise<void> {
  if (!isRateLimitStoreDurable()) {
    const position = memoryRows.findIndex((row) => row.id === id);
    if (position >= 0) memoryRows.splice(position, 1);
    return;
  }
  const { error } = await getSupabaseAdminClient().from("anonymous_rate_limit_events").delete().eq("id", Number(id));
  if (error) throw new Error(`RATE_LIMIT_STORE_DELETE_FAILED:${error.message}`);
}
