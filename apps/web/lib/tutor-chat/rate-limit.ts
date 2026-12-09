import "server-only";

/**
 * Per-learner speed bump for POST /api/tutor/chat: 40 messages per 10 minutes.
 * In-process sliding window (each serverless instance keeps its own Map, and a
 * cold start forgets it), the same approach as the résumé extract limit. It
 * stops one client from looping the paid model, not a hard quota.
 */

export const TUTOR_CHAT_LIMIT = 40;
export const TUTOR_CHAT_WINDOW_MS = 10 * 60 * 1000;
const MAX_KEYS = 10_000;

const hits = new Map<string, number[]>();

export function resetTutorChatRateLimitForTests(): void {
  hits.clear();
}

export type TutorChatRateLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

export function checkTutorChatRateLimit(userId: string, now: number = Date.now()): TutorChatRateLimitResult {
  const cutoff = now - TUTOR_CHAT_WINDOW_MS;
  const recent = (hits.get(userId) ?? []).filter((time) => time > cutoff);
  if (recent.length >= TUTOR_CHAT_LIMIT) {
    hits.set(userId, recent);
    return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((recent[0]! + TUTOR_CHAT_WINDOW_MS - now) / 1000)) };
  }
  if (!hits.has(userId) && hits.size >= MAX_KEYS) {
    for (const key of hits.keys()) {
      if (hits.size < MAX_KEYS) break;
      hits.delete(key);
    }
  }
  recent.push(now);
  hits.delete(userId);
  hits.set(userId, recent);
  return { ok: true };
}
