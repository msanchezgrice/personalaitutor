import "server-only";

import { createHash } from "node:crypto";
import { countRecentCareerMaps, findOldestRecentCareerMapAt, type CareerMapCountScope } from "@/lib/career-map/store";

/**
 * Abuse protection for the anonymous career map endpoint. Every map costs one
 * or two LLM calls, so we cap attempts per hashed IP and globally. Raw IPs are
 * never stored: only sha256(secret + ip).
 *
 * Two kinds of per-IP cap:
 * - billable (5 per hour, 15 per day): maps that reached the model and did not
 *   fail. A failed map or a prepared draft that never started does not use up
 *   a visitor's allowance, so a person whose first tries fail can try again.
 * - attempts (20 per hour, 60 per day): every attempt, failed or not, so
 *   failures cannot be used to call the model without limit.
 * The global cap (1500 per day) counts every attempt.
 *
 * Override with CAREER_MAP_LIMIT_HOUR, CAREER_MAP_LIMIT_DAY,
 * CAREER_MAP_LIMIT_ATTEMPTS_HOUR, CAREER_MAP_LIMIT_ATTEMPTS_DAY and
 * CAREER_MAP_LIMIT_GLOBAL_DAY.
 */

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export const CAREER_MAP_DEFAULT_LIMITS = { hour: 5, day: 15, attemptsHour: 20, attemptsDay: 60, globalDay: 1500 } as const;

let warnedMissingSecret = false;

function ipHashSecret(): string {
  const secret =
    process.env.CAREER_MAP_IP_SALT?.trim() ||
    process.env.IP_HASH_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.CLERK_SECRET_KEY?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === "production" && !warnedMissingSecret) {
    warnedMissingSecret = true;
    console.warn("[career-map] CAREER_MAP_IP_SALT is not set; IP hashes use a built-in salt");
  }
  return "career-map-local-ip-salt";
}

/** First client IP from the proxy headers Vercel sets, or "unknown". */
export function getRequestIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const real = req.headers.get("x-real-ip")?.trim() || req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  return real || "unknown";
}

/** sha256 of a server secret plus the request IP, hex encoded. */
export function hashRequestIp(req: Request): string {
  return createHash("sha256").update(`${ipHashSecret()}:${getRequestIp(req)}`).digest("hex");
}

function envLimit(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

export function resolveCareerMapLimits() {
  return {
    hour: envLimit("CAREER_MAP_LIMIT_HOUR", CAREER_MAP_DEFAULT_LIMITS.hour),
    day: envLimit("CAREER_MAP_LIMIT_DAY", CAREER_MAP_DEFAULT_LIMITS.day),
    attemptsHour: envLimit("CAREER_MAP_LIMIT_ATTEMPTS_HOUR", CAREER_MAP_DEFAULT_LIMITS.attemptsHour),
    attemptsDay: envLimit("CAREER_MAP_LIMIT_ATTEMPTS_DAY", CAREER_MAP_DEFAULT_LIMITS.attemptsDay),
    globalDay: envLimit("CAREER_MAP_LIMIT_GLOBAL_DAY", CAREER_MAP_DEFAULT_LIMITS.globalDay),
  };
}

export type CareerMapRateLimitScope = "hour" | "day" | "attempts_hour" | "attempts_day" | "global";

export type CareerMapRateLimitResult =
  | { ok: true }
  | { ok: false; scope: CareerMapRateLimitScope; limit: number; retryAfterSeconds: number };

async function retryAfter(input: { ipHash?: string; sinceIso: string; windowMs: number; now: number; scope: CareerMapCountScope }) {
  const oldest = await findOldestRecentCareerMapAt({ ipHash: input.ipHash, sinceIso: input.sinceIso, scope: input.scope });
  if (!oldest) return 60;
  const freesAt = Date.parse(oldest) + input.windowMs;
  return Math.max(1, Math.ceil((freesAt - input.now) / 1000));
}

/**
 * `includesCurrent`: the caller has already recorded this attempt, so the
 * counts include it and an attempt is refused when a count goes OVER its limit
 * (the Nth of N allowed attempts still passes). Recording first is what makes
 * the limit hold under parallel requests.
 *
 * `currentIsBillable` (defaults to `includesCurrent`): whether that recorded
 * attempt is in the billable counts too. A freshly prepared draft is not (it
 * becomes billable when it is claimed), so the billable counts must not
 * subtract it.
 */
export async function checkCareerMapRateLimit(
  ipHash: string,
  now: Date = new Date(),
  options: { includesCurrent?: boolean; currentIsBillable?: boolean } = {},
): Promise<CareerMapRateLimitResult> {
  const limits = resolveCareerMapLimits();
  const ownAll = options.includesCurrent ? 1 : 0;
  const ownBillable = options.includesCurrent && (options.currentIsBillable ?? true) ? 1 : 0;
  const nowMs = now.getTime();
  const hourAgo = new Date(nowMs - HOUR_MS).toISOString();
  const dayAgo = new Date(nowMs - DAY_MS).toISOString();

  const [hourCount, dayCount, attemptsHourCount, attemptsDayCount, globalCount] = await Promise.all([
    countRecentCareerMaps({ ipHash, sinceIso: hourAgo, scope: "billable" }),
    countRecentCareerMaps({ ipHash, sinceIso: dayAgo, scope: "billable" }),
    countRecentCareerMaps({ ipHash, sinceIso: hourAgo, scope: "all" }),
    countRecentCareerMaps({ ipHash, sinceIso: dayAgo, scope: "all" }),
    countRecentCareerMaps({ sinceIso: dayAgo, scope: "all" }),
  ]);

  const checks: Array<{
    scope: CareerMapRateLimitScope;
    count: number;
    own: number;
    limit: number;
    ipHash?: string;
    sinceIso: string;
    windowMs: number;
    countScope: CareerMapCountScope;
  }> = [
    { scope: "global", count: globalCount, own: ownAll, limit: limits.globalDay, sinceIso: dayAgo, windowMs: DAY_MS, countScope: "all" },
    { scope: "attempts_day", count: attemptsDayCount, own: ownAll, limit: limits.attemptsDay, ipHash, sinceIso: dayAgo, windowMs: DAY_MS, countScope: "all" },
    { scope: "attempts_hour", count: attemptsHourCount, own: ownAll, limit: limits.attemptsHour, ipHash, sinceIso: hourAgo, windowMs: HOUR_MS, countScope: "all" },
    { scope: "day", count: dayCount, own: ownBillable, limit: limits.day, ipHash, sinceIso: dayAgo, windowMs: DAY_MS, countScope: "billable" },
    { scope: "hour", count: hourCount, own: ownBillable, limit: limits.hour, ipHash, sinceIso: hourAgo, windowMs: HOUR_MS, countScope: "billable" },
  ];

  for (const check of checks) {
    if (check.count - check.own < check.limit) continue;
    return {
      ok: false,
      scope: check.scope,
      limit: check.limit,
      retryAfterSeconds: await retryAfter({
        ipHash: check.ipHash,
        sinceIso: check.sinceIso,
        windowMs: check.windowMs,
        now: nowMs,
        scope: check.countScope,
      }),
    };
  }
  return { ok: true };
}
