import { BRAND_NAME, DEFAULT_CANONICAL_URL } from "@/lib/site";

export type BadgeVerificationStatus = "verified" | "demo";

export type VerifiedSkillBadgeEvidence = {
  completedModules: string[];
  linkedProject: {
    title: string;
    slug: string;
    href: string;
    artifactCount: number;
  } | null;
  artifactLabels: string[];
  evidenceCount: number;
  summary: string;
};

export type VerifiedSkillBadge = {
  /** URL-safe public badge identifier used in `/verify/[badgeId]` and `/api/badges/[badgeId]`. */
  badgeId: string;
  /** Deterministic verification code (e.g., `MAST-2026-A9F4-8C2E`). */
  verificationCode: string;
  /** Skill title (e.g., "AI Workflow Operations"). */
  skillName: string;
  /** URL-safe slug derived from skillName. */
  skillSlug: string;
  /** Learner display name. */
  learnerName: string;
  /** Learner public handle (used for `/u/[handle]`). */
  learnerHandle: string;
  /** Relative path to the learner's hosted proof page (e.g., `/u/demo`). */
  profilePath: string;
  /** Target AI-era role title (e.g., "AI Operations Specialist"). */
  targetRole: string;
  /** `"verified"` for real learner DB skills, `"demo"` for public showcase samples. */
  status: BadgeVerificationStatus;
  /** Human-readable verification label (`Verified by My AI Skill Tutor`). */
  statusLabel: string;
  /** Issuing brand name (`My AI Skill Tutor`). */
  issuerName: string;
  /** ISO-8601 issue timestamp. */
  issuedAt: string;
  /** Concrete evidence backing this verified skill. */
  evidence: VerifiedSkillBadgeEvidence;
  /** True when this badge is a public showcase demo rather than a learner DB record. */
  isDemo: boolean;
};

export const VERIFIED_BADGE_STATUS_LABEL = `Verified by ${BRAND_NAME}`;
export const BADGE_ID_SEPARATOR = "--";

const HANDLE_SEGMENT_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SKILL_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SAFE_BADGE_ID_PATTERN = /^[a-z0-9-]{3,160}$/;

/** Turns a skill name into a clean URL-safe single-dash slug. */
export function slugifySkillName(skillName: string): string {
  const slug = skillName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || "skill";
}

/**
 * Deterministic public badge ID for a real learner's verified skill.
 * Learner handles only ever contain single dashes, so `--` cleanly separates
 * `{handle}` from `{skillSlug}` without needing a separate DB table.
 */
export function buildLearnerBadgeId(handle: string, skillName: string): string {
  const normalizedHandle = handle
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${normalizedHandle}${BADGE_ID_SEPARATOR}${slugifySkillName(skillName)}`;
}

/** Parses `{handle}--{skillSlug}` back into handle + skillSlug, or null if malformed. */
export function parseLearnerBadgeId(
  rawBadgeId: string,
): { handle: string; skillSlug: string } | null {
  const normalized = rawBadgeId.trim().toLowerCase();
  if (!SAFE_BADGE_ID_PATTERN.test(normalized)) return null;
  const separatorIndex = normalized.indexOf(BADGE_ID_SEPARATOR);
  if (separatorIndex <= 0) return null;
  const handle = normalized.slice(0, separatorIndex);
  const skillSlug = normalized.slice(separatorIndex + BADGE_ID_SEPARATOR.length);
  if (!HANDLE_SEGMENT_PATTERN.test(handle)) return null;
  if (!SKILL_SLUG_PATTERN.test(skillSlug)) return null;
  return { handle, skillSlug };
}

export function normalizeBadgeIdInput(raw: string): string | null {
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const normalized = decoded.trim().toLowerCase();
  if (!SAFE_BADGE_ID_PATTERN.test(normalized)) return null;
  return normalized;
}

export function buildBadgeVerifyPath(badgeId: string): string {
  return `/verify/${encodeURIComponent(badgeId)}`;
}

export function buildBadgeVerifyUrl(
  badgeId: string,
  baseUrl: string = DEFAULT_CANONICAL_URL,
): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return `${cleanBase}${buildBadgeVerifyPath(badgeId)}`;
}

export function buildBadgeSvgPath(badgeId: string): string {
  return `/api/badges/${encodeURIComponent(badgeId)}/svg`;
}

export function buildBadgeSvgUrl(
  badgeId: string,
  baseUrl: string = DEFAULT_CANONICAL_URL,
): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return `${cleanBase}${buildBadgeSvgPath(badgeId)}`;
}

export function buildBadgeJsonPath(badgeId: string): string {
  return `/api/badges/${encodeURIComponent(badgeId)}`;
}

/**
 * Formats an ISO date string into a readable US date (e.g. `Dec 8, 2026`).
 * Always uses UTC so server-rendered output matches client rendering.
 */
export function formatBadgeDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "Verified";
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Builds an official LinkedIn "Add to Profile" certification URL pre-filled
 * with the skill name, issuer, issue month/year, credential ID, and public
 * verification link.
 */
export function buildLinkedInAddToProfileUrl(
  badge: Pick<
    VerifiedSkillBadge,
    "badgeId" | "skillName" | "issuerName" | "issuedAt" | "verificationCode"
  >,
  siteUrl: string = DEFAULT_CANONICAL_URL,
): string {
  const url = new URL("https://www.linkedin.com/profile/add");
  url.searchParams.set("startTask", "CERTIFICATION_NAME");
  url.searchParams.set("name", badge.skillName);
  url.searchParams.set("organizationName", badge.issuerName || BRAND_NAME);

  const issued = new Date(badge.issuedAt);
  if (!Number.isNaN(issued.getTime())) {
    url.searchParams.set("issueYear", String(issued.getUTCFullYear()));
    url.searchParams.set("issueMonth", String(issued.getUTCMonth() + 1));
  }

  url.searchParams.set("certUrl", buildBadgeVerifyUrl(badge.badgeId, siteUrl));
  url.searchParams.set("certId", badge.verificationCode);
  return url.toString();
}
