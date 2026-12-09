import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export const ANONYMOUS_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
export const ANONYMOUS_RATE_LIMIT_DAY_MS = 24 * 60 * 60 * 1000; // 24 hours
export const ANONYMOUS_RATE_LIMIT_MAX_PER_IP = 5;
export const ANONYMOUS_RATE_LIMIT_MAX_PER_IDENTITY = 5;
export const ANONYMOUS_RATE_LIMIT_MAX_PER_IP_DAY = 15;
export const ANONYMOUS_RATE_LIMIT_MAX_GLOBAL_DAY = 500;

const buckets = new Map<string, number[]>();

function salt(): string {
  return (
    process.env.RATE_LIMIT_IP_SALT?.trim() ||
    process.env.CAREER_MAP_IP_SALT?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.CLERK_SECRET_KEY?.trim() ||
    "anonymous-rate-limit-local-salt"
  );
}

function envPositiveInt(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function shouldUseSupabaseDurableStore(): boolean {
  const mode = process.env.PERSISTENCE_MODE?.trim().toLowerCase();
  if (mode === "memory") return false;
  return Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY),
  );
}

export function extractClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const real =
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  return real || "unknown";
}

export function hashRateLimitKey(raw: string): string {
  return createHash("sha256").update(`${salt()}:${raw}`).digest("hex").slice(0, 32);
}

export type RateLimitCheckResult =
  | { ok: true; remaining: number }
  | { ok: false; retryAfterSeconds: number; scope?: "burst" | "ip_day" | "global_day" };

function pruneAndRead(key: string, nowMs: number, windowMs: number): number[] {
  const cutoff = nowMs - windowMs;
  const existing = buckets.get(key);
  if (!existing || existing.length === 0) return [];
  const active = existing.filter((ts) => ts > cutoff);
  if (active.length === 0) {
    buckets.delete(key);
  } else if (active.length !== existing.length) {
    buckets.set(key, active);
  }
  return active;
}

/**
 * In-process sliding-window rate limit check across one or more keyed buckets.
 * Checks all keys before recording so a rejected call does not inflate unrelated buckets.
 */
export function consumeRateLimit(input: {
  scope: string;
  keys: Array<{ label: string; value: string; max?: number; windowMs?: number }>;
  maxRequests?: number;
  windowMs?: number;
  nowMs?: number;
}): RateLimitCheckResult {
  const nowMs = input.nowMs ?? Date.now();
  const defaultWindowMs = input.windowMs ?? ANONYMOUS_RATE_LIMIT_WINDOW_MS;
  const defaultMax = input.maxRequests ?? ANONYMOUS_RATE_LIMIT_MAX_PER_IP;

  if (buckets.size > 5000) {
    const cutoff = nowMs - ANONYMOUS_RATE_LIMIT_DAY_MS;
    for (const [key, timestamps] of buckets) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) buckets.delete(key);
      else buckets.set(key, fresh);
    }
  }

  const resolved: Array<{ bucketKey: string; active: number[]; max: number }> = [];
  let minRemaining = Number.POSITIVE_INFINITY;

  for (const entry of input.keys) {
    const normalized = entry.value.trim().toLowerCase();
    if (!normalized) continue;
    const max = entry.max ?? defaultMax;
    const windowMs = entry.windowMs ?? defaultWindowMs;
    const bucketKey = `${input.scope}:${entry.label}:${hashRateLimitKey(normalized)}`;
    const active = pruneAndRead(bucketKey, nowMs, windowMs);
    if (active.length >= max) {
      const oldest = active[0] ?? nowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
      const limitScope =
        entry.label === "global_day"
          ? "global_day"
          : entry.label === "ip_day"
            ? "ip_day"
            : "burst";
      return { ok: false, retryAfterSeconds, scope: limitScope };
    }
    minRemaining = Math.min(minRemaining, Math.max(0, max - active.length - 1));
    resolved.push({ bucketKey, active, max });
  }

  for (const item of resolved) {
    item.active.push(nowMs);
    buckets.set(item.bucketKey, item.active);
  }

  return {
    ok: true,
    remaining: Number.isFinite(minRemaining) ? minRemaining : defaultMax,
  };
}

/**
 * Durable record-then-count rate limiter (matching lib/career-map/rate-limit.ts):
 * - Enforces 10-minute burst caps (IP + optional email/session keys),
 * - Enforces a per-IP 24-hour daily cap, and
 * - Enforces a global 24-hour daily ceiling.
 *
 * In Supabase mode, records & counts persisted rows in `anonymous_rate_limit_events`
 * so limits survive serverless cold starts and concurrent lambdas. In memory mode
 * (or if Supabase is unavailable), falls back cleanly to in-process sliding windows.
 */
export async function consumeDurableRateLimit(input: {
  scope: string;
  ip: string;
  extraKeys?: Array<{ label: string; value: string; max?: number }>;
  maxPerIpBurst?: number;
  maxPerIpDay?: number;
  maxGlobalDay?: number;
  windowMs?: number;
  nowMs?: number;
}): Promise<RateLimitCheckResult> {
  const nowMs = input.nowMs ?? Date.now();
  const windowMs = input.windowMs ?? ANONYMOUS_RATE_LIMIT_WINDOW_MS;
  const maxPerIpBurst = input.maxPerIpBurst ?? ANONYMOUS_RATE_LIMIT_MAX_PER_IP;
  const maxPerIpDay = envPositiveInt(
    "ANON_ASSESSMENT_LIMIT_IP_DAY",
    input.maxPerIpDay ?? ANONYMOUS_RATE_LIMIT_MAX_PER_IP_DAY,
  );
  const maxGlobalDay = envPositiveInt(
    "ANON_ASSESSMENT_LIMIT_GLOBAL_DAY",
    input.maxGlobalDay ?? ANONYMOUS_RATE_LIMIT_MAX_GLOBAL_DAY,
  );

  // Check in-process email/session/IP burst + daily limits first (zero DB roundtrip for obvious floods).
  const memoryCheck = consumeRateLimit({
    scope: input.scope,
    nowMs,
    windowMs,
    keys: [
      { label: "ip", value: input.ip, max: maxPerIpBurst, windowMs },
      { label: "ip_day", value: input.ip, max: maxPerIpDay, windowMs: ANONYMOUS_RATE_LIMIT_DAY_MS },
      { label: "global_day", value: "global", max: maxGlobalDay, windowMs: ANONYMOUS_RATE_LIMIT_DAY_MS },
      ...(input.extraKeys ?? []),
    ],
  });
  if (!memoryCheck.ok) {
    return memoryCheck;
  }

  if (!shouldUseSupabaseDurableStore()) {
    return memoryCheck;
  }

  // Record-then-count against persisted Supabase table so limits hold across lambdas.
  try {
    const supabase = getSupabaseAdminClient();
    const ipHash = hashRateLimitKey(input.ip.trim().toLowerCase() || "unknown");
    const nowIso = new Date(nowMs).toISOString();
    const burstSince = new Date(nowMs - windowMs).toISOString();
    const daySince = new Date(nowMs - ANONYMOUS_RATE_LIMIT_DAY_MS).toISOString();

    const { error: insertError } = await supabase.from("anonymous_rate_limit_events").insert({
      scope: input.scope,
      ip_hash: ipHash,
      created_at: nowIso,
    });
    if (insertError) {
      console.warn(`[rate-limit] durable insert failed (${input.scope}):`, insertError.message);
      return memoryCheck;
    }

    const [burstRes, ipDayRes, globalDayRes] = await Promise.all([
      supabase
        .from("anonymous_rate_limit_events")
        .select("id", { count: "exact", head: true })
        .eq("scope", input.scope)
        .eq("ip_hash", ipHash)
        .gte("created_at", burstSince),
      supabase
        .from("anonymous_rate_limit_events")
        .select("id", { count: "exact", head: true })
        .eq("scope", input.scope)
        .eq("ip_hash", ipHash)
        .gte("created_at", daySince),
      supabase
        .from("anonymous_rate_limit_events")
        .select("id", { count: "exact", head: true })
        .eq("scope", input.scope)
        .gte("created_at", daySince),
    ]);

    const globalDayCount = globalDayRes.count ?? 0;
    if (globalDayCount > maxGlobalDay) {
      return { ok: false, retryAfterSeconds: 3600, scope: "global_day" };
    }

    const ipDayCount = ipDayRes.count ?? 0;
    if (ipDayCount > maxPerIpDay) {
      return { ok: false, retryAfterSeconds: 3600, scope: "ip_day" };
    }

    const burstCount = burstRes.count ?? 0;
    if (burstCount > maxPerIpBurst) {
      return { ok: false, retryAfterSeconds: Math.ceil(windowMs / 1000), scope: "burst" };
    }

    return {
      ok: true,
      remaining: Math.max(0, maxPerIpBurst - burstCount),
    };
  } catch (error) {
    console.warn(
      `[rate-limit] durable check error (${input.scope}):`,
      error instanceof Error ? error.message : "unknown",
    );
    return memoryCheck;
  }
}

export function rateLimitedResponse(message: string, retryAfterSeconds: number) {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "RATE_LIMITED",
        message,
        retryAfterSeconds,
      },
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds),
      },
    },
  );
}

export function resetAnonymousRateLimitsForTests() {
  buckets.clear();
}
