import { browserTrafficType } from "@/lib/traffic-type";

/**
 * Opt-out check for ad-platform calls (Meta Pixel, Conversions API relay,
 * Google Ads conversions).
 *
 * A browser that sends Global Privacy Control (`navigator.globalPrivacyControl
 * === true`) has opted out of sale/sharing, so no ad-platform event is sent for
 * it. Everywhere else (including the server, where there is no navigator) this
 * returns true; first-party funnel analytics are not affected.
 *
 * Self-contained on purpose: tag loading has its own GPC check in the layout.
 */
export function adTrackingAllowed(): boolean {
  // QA traffic (lib/traffic-type.ts): the QA cookie or the flag in this page's URL.
  if (browserTrafficType() === "qa") return false;
  try {
    if (typeof navigator === "undefined" || navigator === null) return true;
    const gpc = (navigator as Navigator & { globalPrivacyControl?: unknown }).globalPrivacyControl;
    return gpc !== true;
  } catch {
    return true;
  }
}
