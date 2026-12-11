import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Short-lived signed claim for a career map, carried through sign-up in the
 * `redirect_url` so a map can be linked to the new account even when the
 * browser that drew it loses its owner cookie on the way (an in-app browser
 * handing off to Safari for email verification, for example).
 *
 * The claim names the map's id, never its share token, so the sign-up URL
 * (which ad pixels can read) does not open the map. It is minted only for the
 * browser that owns the map, expires after 30 minutes, and the claim route
 * honours it only for an unlinked map and an account that has no map yet.
 * Format follows lib/onboarding-session-token.ts: `base64url(json).hmac`.
 */

const CLAIM_VERSION = "v1";
export const CAREER_MAP_CLAIM_TTL_MS = 30 * 60 * 1000;

type CareerMapClaimPayload = {
  v: typeof CLAIM_VERSION;
  mapId: string;
  exp: number;
};

function claimSecret(): string {
  const explicit = process.env.CAREER_MAP_CLAIM_SECRET?.trim();
  if (explicit) return explicit;
  const fallback =
    process.env.ONBOARDING_SESSION_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    process.env.CLERK_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (fallback) return fallback;
  if (process.env.NODE_ENV === "production") {
    throw new Error("CAREER_MAP_CLAIM_SECRET_MISSING");
  }
  return "dev-career-map-claim-secret";
}

function sign(payloadEncoded: string): string {
  // Domain-separated so a claim can never verify as another HMAC token sharing the secret.
  return createHmac("sha256", claimSecret()).update(`career-map-claim:${payloadEncoded}`).digest("base64url");
}

export function issueCareerMapClaim(input: { mapId: string; now?: number; ttlMs?: number }): string {
  const now = input.now ?? Date.now();
  const payload: CareerMapClaimPayload = {
    v: CLAIM_VERSION,
    mapId: input.mapId,
    exp: now + (input.ttlMs ?? CAREER_MAP_CLAIM_TTL_MS),
  };
  const payloadEncoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${payloadEncoded}.${sign(payloadEncoded)}`;
}

function decodePayload(payloadEncoded: string): CareerMapClaimPayload | null {
  try {
    const payload = JSON.parse(Buffer.from(payloadEncoded, "base64url").toString("utf8")) as Partial<CareerMapClaimPayload> | null;
    if (!payload || payload.v !== CLAIM_VERSION) return null;
    if (typeof payload.mapId !== "string" || !payload.mapId || payload.mapId.length > 80) return null;
    if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) return null;
    return { v: CLAIM_VERSION, mapId: payload.mapId, exp: payload.exp };
  } catch {
    return null;
  }
}

/**
 * The map id a claim names, without checking the signature or expiry. Only for
 * the owner-cookie path, where the cookie itself proves ownership.
 */
export function readCareerMapClaimMapId(claim: string | null | undefined): string | null {
  if (!claim || claim.length > 600) return null;
  const [payloadEncoded] = claim.trim().split(".");
  return payloadEncoded ? (decodePayload(payloadEncoded)?.mapId ?? null) : null;
}

/** The map id of a valid, unexpired claim, or null. */
export function verifyCareerMapClaim(claim: string | null | undefined, now: number = Date.now()): string | null {
  if (!claim || claim.length > 600) return null;
  const parts = claim.trim().split(".");
  if (parts.length !== 2) return null;
  const [payloadEncoded, providedSig] = parts as [string, string];
  if (!payloadEncoded || !providedSig) return null;
  const expectedBuf = Buffer.from(sign(payloadEncoded), "utf8");
  const providedBuf = Buffer.from(providedSig, "utf8");
  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) return null;
  const payload = decodePayload(payloadEncoded);
  if (!payload || now > payload.exp) return null;
  return payload.mapId;
}
