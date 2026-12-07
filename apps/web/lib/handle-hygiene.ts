/**
 * Shared filter for synthetic / QA learner handles so automated test accounts
 * never leak into sitemap.xml or get indexed by search engines.
 */
const SYNTHETIC_QA_HANDLE_PATTERNS: readonly RegExp[] = [
  /^e2e[-_]/i,
  /^test[-_]/i,
  /^quiz[-_]user(?:[-_]|$)/i,
  /^qa[-_](?:user|bot|smoke|test|check|run)(?:$|[-_0-9])/i,
  /^smoke[-_]test/i,
  /^playwright[-_]/i,
];

export function isSyntheticOrQaHandle(handle: string | null | undefined): boolean {
  if (typeof handle !== "string") return false;
  const normalized = handle.trim().toLowerCase();
  if (!normalized) return false;
  return SYNTHETIC_QA_HANDLE_PATTERNS.some((pattern) => pattern.test(normalized));
}
