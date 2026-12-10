/**
 * Facebook Pixel tracking utility.
 *
 * Standard events mapped to the user funnel:
 *   1. PageView          – fires automatically via base pixel on every page load
 *   2. ViewContent        – landing page / key content views
 *   3. CompleteRegistration – Clerk sign-up completes (account created)
 *   4. Lead               – quiz / assessment completed
 *   4b. Lead (career_map) – a career map was generated (/map)
 *   5. StartTrial         – Stripe checkout completed, 7-day free trial started
 *   6. Purchase           – first paid invoice (server only, billing relay)
 *
 * Custom events (prefixed with app namespace):
 *   - OnboardingStart     – user begins the onboarding wizard
 *   - QuizStart           – assessment attempt started
 *   - QuizComplete        – assessment submitted with score
 *   - OnboardingComplete  – user finishes full onboarding
 *   - MapEmailSaved       – email saved on a career map (server relay only)
 *   - MapSignupClicked    – sign-up CTA clicked on a career map (server relay only)
 *
 * Career map pages (/map/{token}): the URL carries the token that opens the
 * map, and every browser pixel hit sends the page URL (`dl`). So the browser
 * pixel sends nothing from those pages: the automatic PageView is skipped
 * (FB_PIXEL_PAGEVIEW_SNIPPET in the layout bootstrap, which also switches off
 * the pixel's own pushState PageView and sends ours for public paths only), and events
 * there go through the Conversions API relay with a redacted URL instead.
 *
 * Usage:
 *   import { fbEvent, fbCustomEvent } from "@/lib/fb-pixel";
 *   fbEvent("CompleteRegistration", { content_name: "clerk_signup" });
 *   fbCustomEvent("QuizComplete", { score: 0.82 });
 */

/* ---------- private (token) paths ---------- */

/** /map/{token} — the map result page. Plain /map (the input page) is public. */
const PRIVATE_PIXEL_PATH = /^\/map\/[^/?#]+/;

export function isPrivatePixelPath(pathname: string | null | undefined): boolean {
  return typeof pathname === "string" && PRIVATE_PIXEL_PATH.test(pathname);
}

/**
 * Replaces `fbq('track', 'PageView');` in the layout's pixel bootstrap. On a
 * /map/{token} page the automatic PageView is not sent (it would carry the
 * token in `dl`); a flag tells the map page to send a redacted server-side
 * PageView instead, and the pixel's pushState auto-PageView is switched off.
 */
export const FB_PIXEL_PAGEVIEW_SNIPPET = [
  // fbevents.js reads this flag once, when it loads, so it has to be set on
  // the stub here. Setting it later does not stop its own history listener,
  // which would send /map/{token} to Meta as the page location.
  "window.fbq.disablePushState=true;",
  "(function(w){",
  "var priv=/^\\/map\\/[^/?#]+/;",
  "function isPriv(){return priv.test(w.location.pathname);}",
  "if(isPriv()){w.__mastFbPageViewDeferred=true;}else{fbq('track','PageView');}",
  // Our own page views for in-app navigation, minus the private paths.
  "var h=w.history;if(!h||!h.pushState)return;",
  "var last=w.location.href;",
  "function onNav(){var href=w.location.href;if(href===last)return;last=href;if(!isPriv()&&typeof w.fbq==='function')w.fbq('track','PageView');}",
  "['pushState','replaceState'].forEach(function(k){var o=h[k];if(typeof o!=='function')return;h[k]=function(){var r=o.apply(this,arguments);try{onNav();}catch(e){}return r;};});",
  "if(w.addEventListener)w.addEventListener('popstate',function(){try{onNav();}catch(e){}});",
  "})(window);",
].join("");

type FbqWithFlags = ((...args: unknown[]) => void) & { disablePushState?: boolean };

declare global {
  interface Window {
    __mastFbPageViewDeferred?: boolean;
  }
}

/**
 * Stop the pixel's automatic PageView on history changes (it fires for every
 * pushState with the new URL). Call this before navigating to /map/{token}.
 * Returns a function that restores the previous setting.
 */
export function suppressPixelAutoPageViews(): () => void {
  if (typeof window === "undefined" || typeof window.fbq !== "function") return () => {};
  const fbq = window.fbq as FbqWithFlags;
  const previous = fbq.disablePushState;
  fbq.disablePushState = true;
  return () => {
    if (typeof window.fbq !== "function") return;
    (window.fbq as FbqWithFlags).disablePushState = previous;
  };
}

/** Mark that this page's PageView was not sent by the browser pixel. */
export function deferPixelPageView() {
  if (typeof window === "undefined") return;
  window.__mastFbPageViewDeferred = true;
}

/** True once per deferred PageView; clears the flag. */
export function takeDeferredPixelPageView(): boolean {
  if (typeof window === "undefined" || !window.__mastFbPageViewDeferred) return false;
  window.__mastFbPageViewDeferred = false;
  return true;
}

/* ---------- helpers ---------- */

/** True when running in the browser and the pixel snippet has loaded. */
function pixelReady(): boolean {
  return typeof window !== "undefined" && typeof window.fbq === "function";
}

/* ---------- public API ---------- */

/**
 * Fire a Facebook standard event.
 * @see https://developers.facebook.com/docs/meta-pixel/reference#standard-events
 */
export function fbEvent(
  name: string,
  params?: Record<string, unknown>,
  eventId?: string,
): void {
  if (!pixelReady()) return;
  const eventOptions = eventId ? { eventID: eventId } : undefined;
  if (params && eventOptions) {
    window.fbq("track", name, params, eventOptions);
    return;
  }
  if (params) {
    window.fbq("track", name, params);
    return;
  }
  if (eventOptions) {
    window.fbq("track", name, undefined, eventOptions);
    return;
  }
  window.fbq("track", name);
}

/**
 * Fire a Facebook custom event (trackCustom).
 */
export function fbCustomEvent(
  name: string,
  params?: Record<string, unknown>,
  eventId?: string,
): void {
  if (!pixelReady()) return;
  const eventOptions = eventId ? { eventID: eventId } : undefined;
  if (params && eventOptions) {
    window.fbq("trackCustom", name, params, eventOptions);
    return;
  }
  if (params) {
    window.fbq("trackCustom", name, params);
    return;
  }
  if (eventOptions) {
    window.fbq("trackCustom", name, undefined, eventOptions);
    return;
  }
  window.fbq("trackCustom", name);
}

/* ---------- convenience wrappers ---------- */

/** Landing / key content page view (beyond the automatic PageView). */
export function fbViewContent(contentName: string, extras?: Record<string, unknown>, eventId?: string) {
  fbEvent("ViewContent", { content_name: contentName, ...extras }, eventId);
}

/** Clerk sign-up completed → CompleteRegistration. */
export function fbCompleteRegistration(method = "clerk", eventId?: string) {
  fbEvent("CompleteRegistration", {
    content_name: "signup",
    status: true,
    method,
  }, eventId);
}

/** Assessment / quiz submitted → Lead. */
export function fbQuizComplete(score: number, recommendedPaths?: string[], eventId?: string) {
  // Standard event for the ad optimiser
  fbEvent("Lead", {
    content_name: "assessment_complete",
    content_category: "quiz",
    value: score,
    currency: "USD",
  }, eventId);
  // Richer custom event for internal reporting
  fbCustomEvent("QuizComplete", {
    score,
    recommended_paths: recommendedPaths?.join(",") ?? "",
  }, eventId ? `${eventId}_quiz_complete` : undefined);
}

/** User starts onboarding wizard. */
export function fbOnboardingStart(eventId?: string) {
  fbCustomEvent("OnboardingStart", undefined, eventId);
}

/** User starts an assessment attempt. */
export function fbQuizStart(eventId?: string) {
  fbCustomEvent("QuizStart", undefined, eventId);
}

/** Full onboarding flow completed (all steps done). */
export function fbOnboardingComplete(eventId?: string) {
  fbCustomEvent("OnboardingComplete", undefined, eventId);
}

/** User starts Stripe checkout. */
export function fbInitiateCheckout(
  value?: number,
  currency = "USD",
  eventId?: string,
  contentIds?: string[],
) {
  fbEvent("InitiateCheckout", {
    value,
    currency,
    ...(contentIds?.length ? { content_type: "product", content_ids: contentIds } : {}),
  }, eventId);
}

/** Career map generated → Lead (content_name career_map). Fired on /map. */
export function fbCareerMapLead(eventId?: string, extras?: Record<string, unknown>) {
  fbEvent("Lead", { content_name: "career_map", content_category: "career_map", ...extras }, eventId);
}

/**
 * Stripe checkout completed → 7-day free trial started. Meta's standard
 * event for this is StartTrial; no value is reported because no money has
 * moved (first paid invoice → Purchase via the billing relay).
 */
export function fbStartTrial(value?: number, currency?: string, planId?: string, eventId?: string) {
  const params: Record<string, unknown> = { content_name: planId };
  if (typeof value === "number" && Number.isFinite(value)) {
    params.value = value;
    params.currency = currency || "USD";
    params.predicted_ltv = value;
  }
  fbEvent("StartTrial", params, eventId);
}

/** Subscription purchased (not used by the trial flow; see fbStartTrial). */
export function fbSubscribe(value?: number, currency?: string, planId?: string, eventId?: string) {
  // Value-less Subscribe (free-trial start): report the event without
  // fabricating revenue — value/currency/predicted_ltv only when billed.
  const params: Record<string, unknown> = { content_name: planId };
  if (typeof value === "number" && Number.isFinite(value)) {
    params.value = value;
    params.currency = currency || "USD";
    params.predicted_ltv = value;
  }
  fbEvent("Subscribe", params, eventId);
}

/** One-time purchase (verified paid). */
export function fbPurchase(
  value: number,
  currency = "USD",
  contentId?: string,
  eventId?: string,
  extras?: Record<string, unknown>,
) {
  fbEvent(
    "Purchase",
    {
      value,
      currency,
      content_type: "product",
      content_ids: contentId ? [contentId] : undefined,
      ...extras,
    },
    eventId,
  );
}

/* ---------- TypeScript global augmentation ---------- */

declare global {
  interface Window {
    fbq: (...args: unknown[]) => void;
  }
}
