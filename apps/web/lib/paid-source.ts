import type { AttributionEnvelope } from "@/lib/attribution";

export function isMetaAttributionSource(value: string | null | undefined) {
  const source = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!source) return false;

  return (
    source === "fb" ||
    source === "ig" ||
    source === "an" ||
    source.includes("facebook") ||
    source.includes("meta") ||
    source.includes("instagram")
  );
}

export function normalizePaidSource(attribution: AttributionEnvelope | null | undefined) {
  const last = attribution?.last;
  // A network name alone cannot turn a known organic visit into paid traffic.
  const medium = last?.utmMedium?.trim().toLowerCase() ?? "";
  if (/^(?:organic(?:[_ -].*)?|email|referral|direct|social|owned|unpaid|none|\(none\))$/.test(medium)) {
    return "unknown";
  }
  const source = last?.utmSource?.trim().toLowerCase() ?? "";

  if (source.includes("linkedin")) return "linkedin";
  if (source === "x" || source.includes("twitter")) return "x";
  if (isMetaAttributionSource(source)) {
    return "facebook";
  }
  if (source.includes("google") || last?.gclid) return "google";
  if (source.includes("bing") || last?.msclkid) return "bing";
  return "unknown";
}
