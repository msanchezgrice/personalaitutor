/**
 * Shared filter for synthetic / QA learner handles so automated test accounts
 * never leak into sitemap.xml, the employer talent directory, or search
 * engines. Filter in code only; the accounts themselves are left alone.
 */
const SYNTHETIC_QA_HANDLE_PATTERNS: readonly RegExp[] = [
  /^e2e[-_]/i,
  /^test[-_]/i,
  /^quiz[-_]user(?:[-_]|$)/i,
  /^qa[-_](?:user|bot|smoke|test|check|run)(?:$|[-_0-9])/i,
  /^smoke[-_]test/i,
  /^playwright[-_]/i,
  // Production / staging audit accounts (audit-user, prod-audit-1772511546163).
  /^audit[-_](?:user|bot|run|test|check)(?:$|[-_0-9])/i,
  /^(?:prod|production|staging|stage|dev|preview)[-_](?:audit|qa|smoke|e2e|test)(?:$|[-_0-9])/i,
  // Any QA-style word followed by a run timestamp (10+ digits) at the end.
  /(?:^|[-_])(?:audit|qa|e2e|smoke|test|playwright)[-_]?\d{10,}$/i,
];

export function isSyntheticOrQaHandle(handle: string | null | undefined): boolean {
  if (typeof handle !== "string") return false;
  const normalized = handle.trim().toLowerCase();
  if (!normalized) return false;
  return SYNTHETIC_QA_HANDLE_PATTERNS.some((pattern) => pattern.test(normalized));
}
