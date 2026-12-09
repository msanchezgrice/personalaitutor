import { BRAND_DOMAIN, BRAND_NAME } from "@/lib/site";
import { formatBadgeDate, type VerifiedSkillBadge } from "@/lib/badges/types";

export type BadgeSvgVariant = "card" | "compact";

const SANS_STACK =
  "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO_STACK =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

/** Escapes XML text and attribute characters so dynamic values are always safe in SVG. */
export function escapeSvgText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function truncateText(value: string, maxChars: number): string {
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

function renderCompactSvg(badge: VerifiedSkillBadge): string {
  const skill = escapeSvgText(truncateText(badge.skillName, 34));
  const learner = escapeSvgText(
    truncateText(`${badge.learnerName} · @${badge.learnerHandle}`, 38),
  );
  const code = escapeSvgText(badge.verificationCode);
  const issuer = escapeSvgText(badge.issuerName || BRAND_NAME);
  const headerLabel = badge.isDemo
    ? `SAMPLE BADGE · ${issuer.toUpperCase()}`
    : `VERIFIED BY ${issuer.toUpperCase()}`;
  const title = escapeSvgText(
    badge.isDemo
      ? `Sample Verified Skill Badge: ${badge.skillName} (Public Showcase by ${issuer})`
      : `${badge.skillName} — Verified Skill Badge for ${badge.learnerName} by ${issuer}`,
  );
  const desc = escapeSvgText(
    badge.isDemo
      ? `Public showcase sample badge by ${issuer}. Not an active individual credential. Sample code ${badge.verificationCode}.`
      : `Verified by ${issuer}. Verification code ${badge.verificationCode}.`,
  );

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="104" viewBox="0 0 420 104" role="img" aria-label="${title}">`,
    `  <title>${title}</title>`,
    `  <desc>${desc}</desc>`,
    `  <rect x="1" y="1" width="418" height="102" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>`,
    `  <rect x="1" y="1" width="7" height="102" rx="3" fill="#047857"/>`,
    `  <g transform="translate(22, 24)">`,
    `    <circle cx="24" cy="24" r="24" fill="#ECFDF5" stroke="#10B981" stroke-width="2"/>`,
    `    <path d="M24 11l11 4.5v8.2c0 7.1-4.7 13.4-11 15.3-6.3-1.9-11-8.2-11-15.3v-8.2L24 11z" fill="#047857"/>`,
    `    <path d="M18.8 24.4l3.6 3.6 7-7.4" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`,
    `  </g>`,
    `  <text x="84" y="29" font-family="${SANS_STACK}" font-size="11" font-weight="700" letter-spacing="0.08em" fill="#047857">${headerLabel}</text>`,
    `  <text x="84" y="54" font-family="${SANS_STACK}" font-size="17" font-weight="700" fill="#0F172A">${skill}</text>`,
    `  <text x="84" y="75" font-family="${SANS_STACK}" font-size="12.5" font-weight="500" fill="#334155">${learner}</text>`,
    `  <text x="84" y="92" font-family="${MONO_STACK}" font-size="10.5" font-weight="600" fill="#475569">${code}</text>`,
    `</svg>`,
  ].join("\n");
}

function renderCardSvg(badge: VerifiedSkillBadge): string {
  const skill = escapeSvgText(truncateText(badge.skillName, 38));
  const learner = escapeSvgText(truncateText(badge.learnerName, 28));
  const handle = escapeSvgText(truncateText(`@${badge.learnerHandle}`, 24));
  const role = escapeSvgText(truncateText(badge.targetRole, 42));
  const issuedDate = escapeSvgText(formatBadgeDate(badge.issuedAt));
  const code = escapeSvgText(badge.verificationCode);
  const issuer = escapeSvgText(badge.issuerName || BRAND_NAME);
  const statusPill = badge.isDemo ? "SAMPLE BADGE" : "VERIFIED SKILL";
  const evidenceMeta = escapeSvgText(
    `${badge.evidence.evidenceCount} proof artifact${badge.evidence.evidenceCount === 1 ? "" : "s"}`,
  );
  const title = escapeSvgText(
    badge.isDemo
      ? `Sample Verified Skill Badge: ${badge.skillName} (Public Showcase by ${issuer})`
      : `${badge.skillName} — Verified Skill Badge for ${badge.learnerName} (${issuer})`,
  );
  const desc = escapeSvgText(
    badge.isDemo
      ? `Public showcase sample badge by ${issuer}. Not an active individual credential. Target role: ${badge.targetRole}. Sample code ${badge.verificationCode}.`
      : `${badge.statusLabel}. Target role: ${badge.targetRole}. Issued ${formatBadgeDate(badge.issuedAt)}. Code ${badge.verificationCode}.`,
  );

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="204" viewBox="0 0 560 204" role="img" aria-label="${title}">`,
    `  <title>${title}</title>`,
    `  <desc>${desc}</desc>`,
    `  <rect x="1" y="1" width="558" height="202" rx="18" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>`,
    `  <rect x="1" y="1" width="558" height="8" rx="4" fill="#047857"/>`,
    `  <rect x="24" y="28" width="144" height="26" rx="13" fill="#ECFDF5" stroke="#A7F3D0" stroke-width="1.2"/>`,
    `  <circle cx="38" cy="41" r="5" fill="#10B981"/>`,
    `  <text x="50" y="45" font-family="${SANS_STACK}" font-size="11" font-weight="700" letter-spacing="0.06em" fill="#065F46">${statusPill}</text>`,
    `  <text x="536" y="45" text-anchor="end" font-family="${SANS_STACK}" font-size="12" font-weight="600" fill="#475569">${issuer}</text>`,
    `  <g transform="translate(24, 70)">`,
    `    <circle cx="32" cy="32" r="32" fill="#ECFDF5" stroke="#10B981" stroke-width="2"/>`,
    `    <path d="M32 14l15 6.2v11.1c0 9.6-6.4 18.2-15 20.8-8.6-2.6-15-11.2-15-20.8V20.2L32 14z" fill="#047857"/>`,
    `    <path d="M24.8 32.8l4.8 4.8 9.6-10" fill="none" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`,
    `  </g>`,
    `  <text x="104" y="92" font-family="${SANS_STACK}" font-size="22" font-weight="700" fill="#0F172A">${skill}</text>`,
    `  <text x="104" y="116" font-family="${SANS_STACK}" font-size="14" font-weight="600" fill="#1E293B">${learner} <tspan fill="#64748B" font-weight="500">${handle}</tspan></text>`,
    `  <text x="104" y="137" font-family="${SANS_STACK}" font-size="13" font-weight="500" fill="#047857">${role}</text>`,
    `  <line x1="24" y1="156" x2="536" y2="156" stroke="#E2E8E5" stroke-width="1.5"/>`,
    `  <text x="24" y="179" font-family="${SANS_STACK}" font-size="11.5" font-weight="500" fill="#475569">${badge.isDemo ? "Showcase sample" : `Issued ${issuedDate}`} · ${evidenceMeta}</text>`,
    `  <text x="536" y="179" text-anchor="end" font-family="${MONO_STACK}" font-size="11.5" font-weight="700" fill="#0F172A">${code}</text>`,
    `  <text x="536" y="194" text-anchor="end" font-family="${SANS_STACK}" font-size="10" font-weight="500" fill="#64748B">Verify at ${escapeSvgText(BRAND_DOMAIN)}/verify</text>`,
    `</svg>`,
  ].join("\n");
}

/**
 * Renders a self-contained, zero-external-font SVG credential badge.
 * Safe for `<img>`, Markdown READMEs, LinkedIn attachments, and downloads.
 */
export function renderVerifiedBadgeSvg(
  badge: VerifiedSkillBadge,
  options?: { variant?: BadgeSvgVariant },
): string {
  if (options?.variant === "compact") {
    return renderCompactSvg(badge);
  }
  return renderCardSvg(badge);
}
