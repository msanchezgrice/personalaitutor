import { createHmac, timingSafeEqual } from "node:crypto";

const DEFAULT_FALLBACK_SECRET = "my-ai-skill-tutor-verified-badge-v1";
const DEMO_HMAC_KEY = "mast-public-demo-badge-hmac-v1";

export type VerificationCodeInput = {
  subjectId: string;
  learnerHandle: string;
  skillSlug: string;
  /** Optional legacy field — intentionally excluded from the HMAC so adding artifacts never mutates a shared code. */
  issuedAt?: string;
  isDemo?: boolean;
};

function getSigningSecret(isDemo: boolean): string {
  if (isDemo) return DEMO_HMAC_KEY;
  return (
    process.env.BADGE_SIGNING_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.CLERK_SECRET_KEY?.trim() ||
    DEFAULT_FALLBACK_SECRET
  );
}

/**
 * Generates an immutable, tamper-evident verification code from the stable
 * subject identity (`subjectId`, `learnerHandle`, `skillSlug`).
 *
 * Intentionally excludes mutable artifact/profile timestamps so adding new
 * projects or artifacts later NEVER invalidates a code already shared on
 * LinkedIn or with hiring managers.
 *
 * Format:
 * - Live learner badge: `MAST-XXXX-XXXX-XXXX` (48-bit HMAC-SHA256 hex)
 * - Public showcase sample: `MAST-SAMPLE-XXXX-XXXX`
 */
export function computeBadgeVerificationCode(input: VerificationCodeInput): string {
  const isDemo = Boolean(input.isDemo);
  const payload = [
    "v2",
    isDemo ? "demo" : "live",
    input.subjectId.trim().toLowerCase(),
    input.learnerHandle.trim().toLowerCase(),
    input.skillSlug.trim().toLowerCase(),
  ].join("|");

  const digest = createHmac("sha256", getSigningSecret(isDemo))
    .update(payload)
    .digest("hex")
    .toUpperCase();

  if (isDemo) {
    return `MAST-SAMPLE-${digest.slice(0, 4)}-${digest.slice(4, 8)}`;
  }

  return `MAST-${digest.slice(0, 4)}-${digest.slice(4, 8)}-${digest.slice(8, 12)}`;
}

/** Constant-time verification of a candidate verification code. */
export function verifyBadgeVerificationCode(
  input: VerificationCodeInput,
  candidateCode: string,
): boolean {
  const expected = computeBadgeVerificationCode(input);
  const normalized = candidateCode.trim().toUpperCase();
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(normalized, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
