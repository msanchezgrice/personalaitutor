import type { NextRequest } from "next/server";
import { FBCLID_MAX_LENGTH, META_FBC_MAX_LENGTH, validClickId, validMetaFbc } from "@/lib/traffic-type";

export const ATTRIBUTION_STORAGE_KEY = "ai_tutor_attribution_v1";
export const ATTRIBUTION_COOKIE_KEY = "ai_tutor_attribution_v1";

const ATTRIBUTION_QUERY_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  // Meta URL parameters: utm_id={{campaign.id}}, ad_id={{ad.id}} (docs/ads/2026-12b-meta-ads.md).
  "utm_id",
  "ad_id",
  "fbclid",
  "twclid",
  "li_fat_id",
  "gclid",
  "msclkid",
] as const;

type AttributionQueryKey = (typeof ATTRIBUTION_QUERY_KEYS)[number];

export type AcquisitionAttribution = {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  /** Ad platform campaign id (Meta `{{campaign.id}}`). */
  utmId?: string;
  /** Ad platform ad id (Meta `{{ad.id}}`). */
  adId?: string;
  fbclid?: string;
  twclid?: string;
  liFatId?: string;
  gclid?: string;
  msclkid?: string;
  referrer?: string;
  landingPath?: string;
  capturedAt?: string;
};

export type AttributionEnvelope = {
  first?: AcquisitionAttribution;
  last?: AcquisitionAttribution;
};

/**
 * A career map URL carries a token that opens the map, so the token must not
 * end up in analytics rows or attribution cookies. "/map/abc123" -> "/map/:token".
 */
export function redactPrivatePath(value: string): string {
  return value.replace(/(\/map\/)[A-Za-z0-9_%.~-]{8,}/g, "$1:token").replace(/(\/api\/(?:career-map|og\/map)\/)[A-Za-z0-9_%.~-]{8,}/g, "$1:token");
}

function redactOptional<T>(value: T): T {
  return (typeof value === "string" ? redactPrivatePath(value) : value) as T;
}

function cleanPath(value: unknown, maxLen = 300) {
  const cleaned = cleanString(value, maxLen);
  return typeof cleaned === "string" ? redactPrivatePath(cleaned) : cleaned;
}

function cleanString(value: unknown, maxLen = 300) {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim();
  if (!normalized) return undefined;
  return normalized.slice(0, maxLen);
}

function hasAttributionSignal(input: AcquisitionAttribution) {
  return Boolean(
    input.utmSource ||
      input.utmMedium ||
      input.utmCampaign ||
      input.utmContent ||
      input.utmTerm ||
      input.utmId ||
      input.adId ||
      input.fbclid ||
      input.twclid ||
      input.liFatId ||
      input.gclid ||
      input.msclkid,
  );
}

function compactAttribution(input: AcquisitionAttribution): AcquisitionAttribution {
  const result: AcquisitionAttribution = {};
  for (const [key, value] of Object.entries(input) as Array<[keyof AcquisitionAttribution, string | undefined]>) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}

export function sanitizeAttribution(input: Partial<AcquisitionAttribution> | null | undefined) {
  if (!input || typeof input !== "object") return null;

  const sanitized = compactAttribution({
    utmSource: cleanString(input.utmSource),
    utmMedium: cleanString(input.utmMedium),
    utmCampaign: cleanString(input.utmCampaign),
    utmContent: cleanString(input.utmContent),
    utmTerm: cleanString(input.utmTerm),
    utmId: cleanString(input.utmId, 120),
    adId: cleanString(input.adId, 120),
    fbclid: cleanClickId(input.fbclid),
    twclid: cleanString(input.twclid, 200),
    liFatId: cleanString(input.liFatId, 200),
    gclid: cleanString(input.gclid, 200),
    msclkid: cleanString(input.msclkid, 200),
    referrer: cleanPath(input.referrer, 500),
    landingPath: cleanPath(input.landingPath, 300),
    capturedAt: cleanString(input.capturedAt, 40),
  });

  if (!hasAttributionSignal(sanitized) && !sanitized.referrer) return null;
  return sanitized;
}

function normalizeSearchValue(params: URLSearchParams, key: AttributionQueryKey) {
  // A click id is kept whole or dropped, never cut (a cut id no longer matches the click).
  if (key === "fbclid") return cleanClickId(params.get(key));
  return cleanString(params.get(key), 300);
}

/** A Meta click id kept whole (raw id or fbc shape), else undefined: never truncated. */
function cleanClickId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return (trimmed.startsWith("fb.") ? validMetaFbc(trimmed) : validClickId(trimmed)) ?? undefined;
}

function fromSearchParams(params: URLSearchParams, fallbackPath?: string | null): AcquisitionAttribution | null {
  const raw: AcquisitionAttribution = {
    utmSource: normalizeSearchValue(params, "utm_source"),
    utmMedium: normalizeSearchValue(params, "utm_medium"),
    utmCampaign: normalizeSearchValue(params, "utm_campaign"),
    utmContent: normalizeSearchValue(params, "utm_content"),
    utmTerm: normalizeSearchValue(params, "utm_term"),
    utmId: normalizeSearchValue(params, "utm_id"),
    adId: normalizeSearchValue(params, "ad_id"),
    fbclid: normalizeSearchValue(params, "fbclid"),
    twclid: normalizeSearchValue(params, "twclid"),
    liFatId: normalizeSearchValue(params, "li_fat_id"),
    gclid: normalizeSearchValue(params, "gclid"),
    msclkid: normalizeSearchValue(params, "msclkid"),
    landingPath: cleanPath(fallbackPath, 300),
    capturedAt: new Date().toISOString(),
  };

  return sanitizeAttribution(raw);
}

export function parseAttributionCookieValue(raw: string | null | undefined): AttributionEnvelope | null {
  if (!raw) return null;

  try {
    const decoded = decodeURIComponent(raw);
    const parsed = JSON.parse(decoded) as AttributionEnvelope;
    const first = sanitizeAttribution(parsed?.first ?? null);
    const last = sanitizeAttribution(parsed?.last ?? null);
    if (!first && !last) return null;
    return { first: first ?? undefined, last: last ?? undefined };
  } catch {
    return null;
  }
}

export function readAttributionFromCookieHeader(cookieHeader: string | null | undefined): AttributionEnvelope | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() !== ATTRIBUTION_COOKIE_KEY) continue;
    return parseAttributionCookieValue(part.slice(idx + 1).trim());
  }
  return null;
}

function readAttributionCookie(req: NextRequest) {
  const fromCookiesApi = req.cookies?.get?.(ATTRIBUTION_COOKIE_KEY)?.value;
  if (fromCookiesApi) {
    return parseAttributionCookieValue(fromCookiesApi);
  }
  return readAttributionFromCookieHeader(req.headers?.get?.("cookie"));
}

export function toAttributionCookieValue(envelope: AttributionEnvelope) {
  const next: AttributionEnvelope = {
    first: sanitizeAttribution(envelope.first ?? null) ?? undefined,
    last: sanitizeAttribution(envelope.last ?? null) ?? undefined,
  };
  return encodeURIComponent(JSON.stringify(next));
}

export function extractAttributionFromRequest(req: NextRequest) {
  const url = req.nextUrl ?? new URL(req.url);
  const fromQuery = fromSearchParams(url.searchParams, url.pathname);
  const cookie = readAttributionCookie(req);
  if (!fromQuery && cookie) {
    return cookie;
  }

  const fallbackReferrer = cleanString(req.headers?.get?.("referer"), 500);
  const incomingLast = fromQuery
    ? sanitizeAttribution({
        ...fromQuery,
        referrer: fromQuery.referrer ?? fallbackReferrer,
        landingPath: fromQuery.landingPath ?? url.pathname,
        capturedAt: new Date().toISOString(),
      })
    : sanitizeAttribution({
        referrer: fallbackReferrer,
        landingPath: url.pathname,
        capturedAt: new Date().toISOString(),
      });

  const incomingFirst = sanitizeAttribution(cookie?.first ?? fromQuery ?? incomingLast ?? null);

  if (!incomingFirst && !incomingLast) return null;

  return {
    first: incomingFirst ?? undefined,
    last: incomingLast ?? undefined,
  } satisfies AttributionEnvelope;
}

export function mergeAttribution(
  base: AttributionEnvelope | null | undefined,
  incoming: AttributionEnvelope | null | undefined,
) {
  const safeBase = {
    first: sanitizeAttribution(base?.first ?? null) ?? undefined,
    last: sanitizeAttribution(base?.last ?? null) ?? undefined,
  } satisfies AttributionEnvelope;

  const safeIncoming = {
    first: sanitizeAttribution(incoming?.first ?? null) ?? undefined,
    last: sanitizeAttribution(incoming?.last ?? null) ?? undefined,
  } satisfies AttributionEnvelope;

  const mergedFirst = safeBase.first ?? safeIncoming.first;
  const mergedLast = safeIncoming.last ?? safeBase.last;

  if (!mergedFirst && !mergedLast) return null;

  return {
    first: mergedFirst,
    last: mergedLast,
  } satisfies AttributionEnvelope;
}

export const attributionCaptureScript = `
(function () {
  var STORAGE_KEY = ${JSON.stringify(ATTRIBUTION_STORAGE_KEY)};
  var COOKIE_KEY = ${JSON.stringify(ATTRIBUTION_COOKIE_KEY)};
  var COOKIE_TTL_SECONDS = 60 * 60 * 24 * 30;

  // Mirrors cleanClickId: a click id is kept whole or dropped, never cut.
  function cleanClickId(value) {
    if (typeof value !== "string") return undefined;
    var trimmed = value.trim();
    if (!trimmed) return undefined;
    if (/^fb\\.\\d{1,2}\\.\\d{10,13}\\.[A-Za-z0-9_-]+$/.test(trimmed) && trimmed.length <= ${META_FBC_MAX_LENGTH}) return trimmed;
    return new RegExp("^[A-Za-z0-9_-]{1,${FBCLID_MAX_LENGTH}}$").test(trimmed) ? trimmed : undefined;
  }

  function clean(value, maxLen) {
    if (typeof value !== "string") return undefined;
    var trimmed = value.trim();
    if (!trimmed) return undefined;
    return trimmed.slice(0, maxLen || 300);
  }

  function redactOptional(value) {
    if (typeof value !== "string") return value;
    return value
      .replace(/(\\/map\\/)[A-Za-z0-9_%.~-]{8,}/g, "$1:token")
      .replace(/(\\/api\\/(?:career-map|og\\/map)\\/)[A-Za-z0-9_%.~-]{8,}/g, "$1:token");
  }

  function readStorage() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch {
      // Fall through to cookie read.
    }
    try {
      var m = document.cookie.match(new RegExp("(?:^|; )" + COOKIE_KEY + "=([^;]+)"));
      if (m && m[1]) {
        var cookieParsed = JSON.parse(decodeURIComponent(m[1]));
        if (cookieParsed && typeof cookieParsed === "object") return cookieParsed;
      }
    } catch {
      return null;
    }
    return null;
  }

  function writeStorage(value) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    } catch {
      return;
    }
  }

  function writeCookie(value) {
    try {
      var encoded = encodeURIComponent(JSON.stringify(value));
      var cookie = COOKIE_KEY + "=" + encoded + "; Max-Age=" + String(COOKIE_TTL_SECONDS) + "; Path=/; SameSite=Lax";
      if (window.location && window.location.protocol === "https:") {
        cookie += "; Secure";
      }
      document.cookie = cookie;
    } catch {
      return;
    }
  }

  var params = new URLSearchParams(window.location.search || "");
  var raw = {
    utmSource: clean(params.get("utm_source")),
    utmMedium: clean(params.get("utm_medium")),
    utmCampaign: clean(params.get("utm_campaign")),
    utmContent: clean(params.get("utm_content")),
    utmTerm: clean(params.get("utm_term")),
    utmId: clean(params.get("utm_id"), 120),
    adId: clean(params.get("ad_id"), 120),
    fbclid: cleanClickId(params.get("fbclid")),
    twclid: clean(params.get("twclid"), 200),
    liFatId: clean(params.get("li_fat_id"), 200),
    gclid: clean(params.get("gclid"), 200),
    msclkid: clean(params.get("msclkid"), 200),
    landingPath: redactOptional(clean(window.location.pathname, 300)),
    referrer: redactOptional(clean(document.referrer, 500)),
    capturedAt: new Date().toISOString(),
  };

  var current = {};
  var keys = Object.keys(raw);
  for (var i = 0; i < keys.length; i++) {
    var key = keys[i];
    if (raw[key] !== undefined) {
      current[key] = raw[key];
    }
  }

  var hasSignal = Boolean(
    current.utmSource ||
    current.utmMedium ||
    current.utmCampaign ||
    current.utmContent ||
    current.utmTerm ||
    current.utmId ||
    current.adId ||
    current.fbclid ||
    current.twclid ||
    current.liFatId ||
    current.gclid ||
    current.msclkid,
  );

  var existing = readStorage() || {};
  if (!hasSignal) {
    // Never overwrite captured UTM/click-id attribution on internal hops or auth/checkout redirects.
    if (existing.first || existing.last) return;
    if (!current.referrer) return;
    var host = window.location && window.location.host;
    if (host && current.referrer.indexOf("://" + host) !== -1) return;
  }

  var nextLast = current;
  if (hasSignal && existing.last && !current.utmSource && !current.utmCampaign && !current.gclid && !current.msclkid) {
    nextLast = Object.assign({}, existing.last, current);
  }

  var envelope = {
    first: existing.first || current,
    last: nextLast,
  };

  writeStorage(envelope);
  writeCookie(envelope);
})();
`;

export function readClientAttributionEnvelope() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AttributionEnvelope;
    const first = sanitizeAttribution(parsed?.first ?? null);
    const last = sanitizeAttribution(parsed?.last ?? null);
    if (!first && !last) return null;
    return {
      first: first ?? undefined,
      last: last ?? undefined,
    } satisfies AttributionEnvelope;
  } catch {
    return null;
  }
}

/**
 * Attribution for server-side events (career_map_created and friends): the
 * last touch, falling back to the first, plus the ad ids. The click id itself
 * is not copied into analytics, only whether one was present.
 */
export function serverEventAttributionProps(envelope: AttributionEnvelope | null | undefined) {
  const last = envelope?.last;
  const first = envelope?.first;
  const pick = (key: keyof AcquisitionAttribution) => last?.[key] ?? first?.[key] ?? undefined;
  return {
    utm_source: pick("utmSource"),
    utm_medium: pick("utmMedium"),
    utm_campaign: pick("utmCampaign"),
    utm_content: pick("utmContent"),
    utm_term: pick("utmTerm"),
    utm_id: pick("utmId"),
    ad_id: pick("adId"),
    landing_path: pick("landingPath"),
    fbclid_present: Boolean(last?.fbclid ?? first?.fbclid),
  };
}
