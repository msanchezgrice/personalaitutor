import "server-only";
import { createHash } from "node:crypto";

/**
 * Speed bump for the model-graded path of POST /api/vignettes/evaluate.
 * The endpoint is public, so each client (hashed IP) gets a few AI gradings
 * per window; past that it still gets a scorecard, from the deterministic
 * grader. In-process sliding window like the tutor chat limit: per serverless
 * instance, forgotten on cold start. It stops a loop from burning the paid
 * model, it is not a quota.
 */

export const VIGNETTE_AI_LIMIT = 12;
export const VIGNETTE_AI_WINDOW_MS = 10 * 60 * 1000;
const MAX_KEYS = 10_000;

const hits = new Map<string, number[]>();

export function resetVignetteRateLimitForTests(): void {
  hits.clear();
}

export function vignetteClientKey(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || req.headers.get("x-real-ip")?.trim() || "unknown";
  return createHash("sha256").update(`vignettes:${ip}`).digest("hex").slice(0, 32);
}

/** Records the attempt and says whether the AI grader may be used for it. */
export function takeVignetteAiSlot(key: string, now: number = Date.now()): boolean {
  const cutoff = now - VIGNETTE_AI_WINDOW_MS;
  const recent = (hits.get(key) ?? []).filter((time) => time > cutoff);
  if (recent.length >= VIGNETTE_AI_LIMIT) {
    hits.set(key, recent);
    return false;
  }
  if (!hits.has(key) && hits.size >= MAX_KEYS) {
    for (const existing of hits.keys()) {
      if (hits.size < MAX_KEYS) break;
      hits.delete(existing);
    }
  }
  recent.push(now);
  hits.delete(key);
  hits.set(key, recent);
  return true;
}
