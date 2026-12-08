/** Lower-cased, trimmed email, or null when it is not a plausible address. */
export function normalizeEnrichmentEmail(input: string | null | undefined): string | null {
  if (typeof input !== "string") return null;
  const normalized = input.trim().toLowerCase();
  if (!normalized || normalized.length > 320) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) return null;
  return normalized;
}

/**
 * Obvious non-people: example/test domains, QA plus-addresses, and anything
 * listed in CONTACT_ENRICHMENT_SKIP_EMAILS (comma-separated; an entry that
 * starts with "@" matches a whole domain).
 */
export function isSkippedEnrichmentEmail(email: string): boolean {
  const [local = "", domain = ""] = email.split("@");
  if (domain === "example.com" || domain === "example.org") return true;
  if (domain.startsWith("test.")) return true;
  const plus = local.indexOf("+");
  if (plus >= 0 && local.slice(plus).includes("+qa")) return true;
  const extra = String(process.env.CONTACT_ENRICHMENT_SKIP_EMAILS || "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  for (const entry of extra) {
    if (entry === email) return true;
    if (entry.startsWith("@") && email.endsWith(entry)) return true;
  }
  return false;
}
