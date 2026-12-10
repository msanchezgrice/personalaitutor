import { createHash } from "node:crypto";

/**
 * Per-client limit for the public MCP endpoint. In memory, per server
 * instance, so listing tools never depends on the database. On Vercel each
 * warm instance keeps its own window, so the effective limit across instances
 * is a multiple of this one; that is acceptable here because every tool is a
 * cheap read of bundled data (no model call, no per-call database write).
 *
 * Clients are keyed by a sha256 of their IP; raw IPs are not kept.
 */

export type McpRateLimit = { limit: number; windowMs: number };

export const MCP_DEFAULT_RATE_LIMIT: McpRateLimit = { limit: 120, windowMs: 60_000 };
/** Upper bound on tracked clients per instance; expired windows are dropped first. */
const MAX_TRACKED_CLIENTS = 10_000;

export type RateLimitDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

export type RateLimiter = {
  check(clientKey: string, now?: number): RateLimitDecision;
  reset(): void;
};

function envLimit(): McpRateLimit {
  const raw = Number(process.env.MCP_RATE_LIMIT_PER_MINUTE?.trim());
  return Number.isFinite(raw) && raw > 0 ? { limit: Math.floor(raw), windowMs: 60_000 } : MCP_DEFAULT_RATE_LIMIT;
}

/** Fixed window counter per client key. */
export function createRateLimiter(options: McpRateLimit = envLimit()): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();
  const prune = (now: number) => {
    for (const [key, entry] of windows) if (now - entry.start >= options.windowMs) windows.delete(key);
    // Still full: drop the oldest entries (Map keeps insertion order).
    while (windows.size >= MAX_TRACKED_CLIENTS) {
      const oldest = windows.keys().next().value;
      if (oldest === undefined) break;
      windows.delete(oldest);
    }
  };
  return {
    check(clientKey, now = Date.now()) {
      let entry = windows.get(clientKey);
      if (!entry || now - entry.start >= options.windowMs) {
        if (!entry && windows.size >= MAX_TRACKED_CLIENTS) prune(now);
        entry = { start: now, count: 0 };
        windows.set(clientKey, entry);
      }
      entry.count += 1;
      if (entry.count <= options.limit) return { allowed: true };
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((entry.start + options.windowMs - now) / 1000)) };
    },
    reset() {
      windows.clear();
    },
  };
}

/** First client IP from the proxy headers Vercel sets, or "unknown". */
export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return req.headers.get("x-real-ip")?.trim() || req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export function clientKey(req: Request): string {
  return createHash("sha256").update(`mcp:${clientIp(req)}`).digest("hex");
}
