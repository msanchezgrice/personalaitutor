/**
 * QA flag and click-id cookies set by the proxy (apps/web/proxy.ts).
 *
 * - `?pb_traffic_type=qa` marks this browser as QA for 7 days (`=off` clears
 *   it). The conversion relay sends nothing to ad platforms for QA traffic,
 *   and funnel rows, checkout sessions and the purchase relay stamp
 *   `traffic_type: "qa"` so test runs can be filtered out.
 * - `?fbclid=...` with no `_fbc` cookie sets a first-party
 *   `_fbc=fb.1.<ms>.<fbclid>` (90 days), so server-side conversions keep the
 *   click when the pixel is blocked. An existing `_fbc` is never replaced.
 *   Never set for a visitor who sends Global Privacy Control, who gets no ad
 *   tags either (lib/privacy-signals.ts).
 */

export const TRAFFIC_TYPE_COOKIE = "pb_traffic_type";
export const TRAFFIC_TYPE_PARAM = "pb_traffic_type";
export const QA_TRAFFIC_TYPE = "qa";
const QA_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;
const FBC_COOKIE = "_fbc";
const FBC_COOKIE_MAX_AGE = 60 * 60 * 24 * 90;

export type ProxyCookie = { name: string; value: string; maxAge: number };

function readCookie(cookieHeader: string | null | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim() || null;
  }
  return null;
}

/** "qa" when the request carries the QA cookie, otherwise null. */
export function trafficTypeFromCookieHeader(cookieHeader: string | null | undefined): typeof QA_TRAFFIC_TYPE | null {
  return readCookie(cookieHeader, TRAFFIC_TYPE_COOKIE) === QA_TRAFFIC_TYPE ? QA_TRAFFIC_TYPE : null;
}

export function trafficTypeFromRequest(req: {
  cookies?: { get?: (name: string) => { value?: string } | undefined };
  headers?: { get?: (name: string) => string | null };
}): typeof QA_TRAFFIC_TYPE | null {
  const fromApi = req.cookies?.get?.(TRAFFIC_TYPE_COOKIE)?.value;
  if (fromApi !== undefined) return fromApi === QA_TRAFFIC_TYPE ? QA_TRAFFIC_TYPE : null;
  return trafficTypeFromCookieHeader(req.headers?.get?.("cookie"));
}

/**
 * An fbc goes into Stripe checkout metadata (meta_fbc), whose values are
 * capped at 500 characters, so a rebuilt fbc must fit in 500.
 */
export const META_FBC_MAX_LENGTH = 500;
/** "fb.1." + a 13-digit millisecond timestamp + "." is 19 characters; the click id gets the rest. */
export const FBCLID_MAX_LENGTH = META_FBC_MAX_LENGTH - 19;

const CLICK_ID_RE = new RegExp(`^[A-Za-z0-9_-]{1,${FBCLID_MAX_LENGTH}}$`);
const META_FBC_RE = /^fb\.\d{1,2}\.\d{10,13}\.[A-Za-z0-9_-]+$/;

/** A raw click id that can be stored and sent whole, else null (too long or odd characters: never truncated). */
export function validClickId(value: string | null | undefined): string | null {
  const clean = typeof value === "string" ? value.trim() : "";
  return clean && CLICK_ID_RE.test(clean) ? clean : null;
}

/** A value already in Meta's fbc shape (fb.<n>.<ms timestamp>.<click id>) within 500 characters, else null. */
export function validMetaFbc(value: string | null | undefined): string | null {
  const clean = typeof value === "string" ? value.trim() : "";
  if (!clean || clean.length > META_FBC_MAX_LENGTH) return null;
  return META_FBC_RE.test(clean) ? clean : null;
}

/**
 * Meta's documented `_fbc` format from a stored click id: an fbc-shaped value
 * is validated as it is; a raw click id is wrapped. Null for anything
 * malformed or too long, so it never becomes a cookie or reaches a relay.
 */
export function metaFbcFromFbclid(fbclid: string | null | undefined, capturedAtMs: number): string | null {
  const clean = typeof fbclid === "string" ? fbclid.trim() : "";
  if (!clean) return null;
  if (clean.startsWith("fb.")) return validMetaFbc(clean);
  const id = validClickId(clean);
  if (!id) return null;
  const ts = Number.isFinite(capturedAtMs) && capturedAtMs > 0 ? Math.trunc(capturedAtMs) : Date.now();
  return validMetaFbc(`fb.1.${ts}.${id}`);
}

/** Cookies the proxy should set on this response (none for most requests). */
export function proxyCookiesFor(input: {
  searchParams: URLSearchParams;
  cookieHeader: string | null;
  nowMs?: number;
  /** True when the request carries Global Privacy Control: no ad click cookie is set (lib/privacy-signals.ts). */
  gpc?: boolean;
}): ProxyCookie[] {
  const cookies: ProxyCookie[] = [];
  const flag = input.searchParams.get(TRAFFIC_TYPE_PARAM)?.trim().toLowerCase();
  if (flag === QA_TRAFFIC_TYPE) cookies.push({ name: TRAFFIC_TYPE_COOKIE, value: QA_TRAFFIC_TYPE, maxAge: QA_COOKIE_MAX_AGE });
  else if (flag === "off" && readCookie(input.cookieHeader, TRAFFIC_TYPE_COOKIE)) cookies.push({ name: TRAFFIC_TYPE_COOKIE, value: "", maxAge: 0 });

  const fbclid = input.searchParams.get("fbclid");
  if (fbclid && !input.gpc && !readCookie(input.cookieHeader, FBC_COOKIE)) {
    const fbc = metaFbcFromFbclid(fbclid, input.nowMs ?? Date.now());
    if (fbc) cookies.push({ name: FBC_COOKIE, value: fbc, maxAge: FBC_COOKIE_MAX_AGE });
  }
  return cookies;
}

/**
 * The request header the proxy forwards to the root layout for the hit that
 * carries the flag in its URL (before the cookie exists): "qa" or "off".
 */
export function qaRequestHeaderValue(searchParams: URLSearchParams): "qa" | "off" | null {
  const flag = searchParams.get(TRAFFIC_TYPE_PARAM)?.trim().toLowerCase();
  return flag === QA_TRAFFIC_TYPE ? "qa" : flag === "off" ? "off" : null;
}

/**
 * The browser-side QA test as an inline JS expression: the QA cookie, or the
 * flag in this page's URL (the first hit, before the cookie is set).
 * `?pb_traffic_type=off` clears the cookie in the same response, so it reads false.
 */
export const QA_BROWSER_CHECK =
  '((typeof document!=="undefined"&&/(?:^|;\\s*)pb_traffic_type=qa(?:;|$)/.test(String(document.cookie||"")))||(typeof location!=="undefined"&&/[?&]pb_traffic_type=qa(?:&|$)/i.test(String(location.search||""))))';

/** "qa" in a QA browser (cookie or URL flag), else null. Null on the server. */
export function browserTrafficType(): typeof QA_TRAFFIC_TYPE | null {
  try {
    const cookie = typeof document !== "undefined" ? String(document.cookie || "") : "";
    if (/(?:^|;\s*)pb_traffic_type=qa(?:;|$)/.test(cookie)) return QA_TRAFFIC_TYPE;
    const search =
      typeof window !== "undefined" && window.location ? String(window.location.search || "") : typeof location !== "undefined" ? String(location.search || "") : "";
    return /[?&]pb_traffic_type=qa(?:&|$)/i.test(search) ? QA_TRAFFIC_TYPE : null;
  } catch {
    return null;
  }
}
