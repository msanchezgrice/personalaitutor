import "server-only";

import { createHash } from "node:crypto";
import {
  RESUME_UPDATER_RATE_SCOPE,
  countRateLimitAttempts,
  deleteRateLimitAttempt,
  oldestRateLimitAttemptAt,
  recordRateLimitAttempt,
} from "./rate-limit-store";

/**
 * Rate limit for the free résumé updater: each run is one model call.
 * Same pattern as the Career Map: the attempt is recorded first and counted
 * after (so parallel requests cannot all slip under the limit), and a refused
 * attempt is removed again. Raw IPs are never stored: only sha256(secret:ip).
 *
 * Defaults: 8 runs per day per client, 3 per 10 minutes per client, 1,000 per
 * day for everyone. Override with RESUME_UPDATER_LIMIT_DAY,
 * RESUME_UPDATER_LIMIT_BURST and RESUME_UPDATER_LIMIT_GLOBAL_DAY.
 */

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
export const RESUME_UPDATER_BURST_WINDOW_MS = 10 * MINUTE_MS;
export const RESUME_UPDATER_DEFAULT_LIMITS = { burst: 3, day: 8, globalDay: 1000 } as const;

function envLimit(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

export function resolveResumeUpdaterLimits() {
  return {
    burst: envLimit("RESUME_UPDATER_LIMIT_BURST", RESUME_UPDATER_DEFAULT_LIMITS.burst),
    day: envLimit("RESUME_UPDATER_LIMIT_DAY", RESUME_UPDATER_DEFAULT_LIMITS.day),
    globalDay: envLimit("RESUME_UPDATER_LIMIT_GLOBAL_DAY", RESUME_UPDATER_DEFAULT_LIMITS.globalDay),
  };
}

function salt(): string {
  return (
    process.env.RATE_LIMIT_IP_SALT?.trim() ||
    process.env.CAREER_MAP_IP_SALT?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.CLERK_SECRET_KEY?.trim() ||
    "resume-updater-local-salt"
  );
}

/** First client IP from the proxy headers Vercel sets, or "unknown". */
function requestIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return req.headers.get("x-real-ip")?.trim() || req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export function hashResumeUpdaterClient(req: Request): string {
  return createHash("sha256").update(`${salt()}:resume-updater:${requestIp(req)}`).digest("hex");
}

export type ResumeUpdaterRateLimitResult =
  | { ok: true }
  | { ok: false; scope: "burst" | "day" | "global"; limit: number; retryAfterSeconds: number };

async function retryAfter(input: { ipHash?: string; sinceIso: string; windowMs: number; now: number }): Promise<number> {
  const oldest = await oldestRateLimitAttemptAt({ scope: RESUME_UPDATER_RATE_SCOPE, ipHash: input.ipHash, sinceIso: input.sinceIso }).catch(() => null);
  if (!oldest) return 60;
  return Math.max(1, Math.ceil((Date.parse(oldest) + input.windowMs - input.now) / 1000));
}

/**
 * Records this attempt, then counts (the counts include it). Refused when a
 * count goes over its limit; the refused attempt's record is removed.
 */
export async function consumeResumeUpdaterRateLimit(ipHash: string, now: Date = new Date()): Promise<ResumeUpdaterRateLimitResult> {
  const limits = resolveResumeUpdaterLimits();
  const nowMs = now.getTime();
  const id = await recordRateLimitAttempt({ scope: RESUME_UPDATER_RATE_SCOPE, ipHash, at: now });

  const burstSince = new Date(nowMs - RESUME_UPDATER_BURST_WINDOW_MS).toISOString();
  const daySince = new Date(nowMs - DAY_MS).toISOString();
  const [burstCount, dayCount, globalCount] = await Promise.all([
    countRateLimitAttempts({ scope: RESUME_UPDATER_RATE_SCOPE, ipHash, sinceIso: burstSince }),
    countRateLimitAttempts({ scope: RESUME_UPDATER_RATE_SCOPE, ipHash, sinceIso: daySince }),
    countRateLimitAttempts({ scope: RESUME_UPDATER_RATE_SCOPE, sinceIso: daySince }),
  ]);

  let refused: Exclude<ResumeUpdaterRateLimitResult, { ok: true }> | null = null;
  if (globalCount > limits.globalDay) {
    refused = { ok: false, scope: "global", limit: limits.globalDay, retryAfterSeconds: await retryAfter({ sinceIso: daySince, windowMs: DAY_MS, now: nowMs }) };
  } else if (dayCount > limits.day) {
    refused = { ok: false, scope: "day", limit: limits.day, retryAfterSeconds: await retryAfter({ ipHash, sinceIso: daySince, windowMs: DAY_MS, now: nowMs }) };
  } else if (burstCount > limits.burst) {
    refused = {
      ok: false,
      scope: "burst",
      limit: limits.burst,
      retryAfterSeconds: await retryAfter({ ipHash, sinceIso: burstSince, windowMs: RESUME_UPDATER_BURST_WINDOW_MS, now: nowMs }),
    };
  }
  if (!refused) return { ok: true };
  await deleteRateLimitAttempt(id).catch(() => undefined);
  return refused;
}
