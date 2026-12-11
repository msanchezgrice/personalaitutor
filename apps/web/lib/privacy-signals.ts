/**
 * Global Privacy Control (GPC) opt-out for third-party advertising tags.
 *
 * A browser with GPC switched on sends the `Sec-GPC: 1` request header and
 * exposes `navigator.globalPrivacyControl === true`. For such a visitor we do
 * not load the Meta Pixel, the Google tag (Google Ads and Google Analytics),
 * the LinkedIn Insight tag or the X pixel, and the conversion relay does not
 * forward browser events to ad platforms. First-party product analytics
 * (PostHog, Vercel Analytics) are not affected.
 *
 * Two layers, both needed:
 *  1. Server: the root layout reads the request header and leaves the ad tags
 *     out of the HTML (`adTagsAllowed`).
 *  2. Browser: every ad tag script is wrapped in a `navigator` check
 *     (`guardAdTagScript`), so a page served without the header (a cached
 *     copy, a browser that only sets the JS property) still loads nothing.
 *
 * The privacy policy describes exactly this; keep the two in step
 * (apps/web/components/legal/privacy-content.ts, section "ads-opt-out").
 */

import { QA_BROWSER_CHECK, QA_TRAFFIC_TYPE, trafficTypeFromCookieHeader } from "@/lib/traffic-type";

export const GPC_REQUEST_HEADER = "sec-gpc";

/**
 * Set by the proxy from `?pb_traffic_type=qa|off` on the hit that carries it
 * (lib/traffic-type.ts). QA traffic loads no ad tags, like GPC.
 */
export const QA_REQUEST_HEADER = "x-pb-traffic-type";

/** The browser-side test, inlined into each guarded tag script. */
export const GPC_BROWSER_CHECK = 'typeof navigator!=="undefined"&&navigator.globalPrivacyControl===true';

type HeaderReader = { get(name: string): string | null } | null | undefined;

/** True when the request carries `Sec-GPC: 1`. Any other value, or no header, is false. */
export function hasGpcSignal(headers: HeaderReader): boolean {
  try {
    return headers?.get(GPC_REQUEST_HEADER)?.trim() === "1";
  } catch {
    return false;
  }
}

/** QA traffic: the proxy's header for this hit ("qa" / "off"), else the QA cookie. */
export function isQaTrafficRequest(headers: HeaderReader): boolean {
  try {
    const forwarded = headers?.get(QA_REQUEST_HEADER)?.trim().toLowerCase();
    if (forwarded === QA_TRAFFIC_TYPE) return true;
    if (forwarded === "off") return false;
    return trafficTypeFromCookieHeader(headers?.get("cookie")) === QA_TRAFFIC_TYPE;
  } catch {
    return false;
  }
}

/** Whether the ad tags may be rendered for this request: not for GPC, not for QA traffic. */
export function adTagsAllowed(headers: HeaderReader): boolean {
  return !hasGpcSignal(headers) && !isQaTrafficRequest(headers);
}

/**
 * Wraps an inline ad tag script so it does nothing when the browser has GPC
 * switched on. An empty script stays empty (the tag is not configured).
 */
export function guardAdTagScript(script: string): string {
  if (!script.trim()) return "";
  return `if(!(${GPC_BROWSER_CHECK})&&!${QA_BROWSER_CHECK}){\n${script}\n}`;
}

/**
 * An inline script that adds `<script async src=...>` to the page, so an
 * external ad loader can sit behind the same GPC guard as the inline tags.
 */
export function buildAsyncScriptLoader(src: string): string {
  if (!src.trim()) return "";
  return `(function(d){var s=d.createElement("script");s.async=true;s.src=${JSON.stringify(src)};var f=d.getElementsByTagName("script")[0];if(f&&f.parentNode){f.parentNode.insertBefore(s,f);}else{d.head.appendChild(s);}})(document);`;
}
