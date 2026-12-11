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

/** Meta's documented `_fbc` format, from a raw fbclid; null for anything that is not a plain click id. */
export function metaFbcFromFbclid(fbclid: string | null | undefined, capturedAtMs: number): string | null {
  const clean = typeof fbclid === "string" ? fbclid.trim() : "";
  if (!clean) return null;
  if (clean.startsWith("fb.")) return clean;
  if (!/^[A-Za-z0-9_-]{1,500}$/.test(clean)) return null;
  const ts = Number.isFinite(capturedAtMs) && capturedAtMs > 0 ? Math.trunc(capturedAtMs) : Date.now();
  return `fb.1.${ts}.${clean}`;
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
