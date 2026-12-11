import {
  captureAnalyticsEvent,
  createAnalyticsEventId,
  getOrCreateFunnelVisitorId,
} from "@/lib/analytics";
import { adTrackingAllowed } from "@/lib/ad-consent";
import { readClientAttributionEnvelope, redactPrivatePath, type AttributionEnvelope } from "@/lib/attribution";
import {
  fbCareerMapLead,
  fbCompleteRegistration,
  fbViewContent,
  fbInitiateCheckout,
  fbOnboardingComplete,
  fbOnboardingStart,
  fbPurchase,
  fbQuizComplete,
  fbQuizStart,
  fbStartTrial,
  isPrivatePixelPath,
} from "@/lib/fb-pixel";
import { trackGa4Event, trackGoogleAdsConversion } from "@/lib/google-ads";

const linkedInSignupConversionId = Number(process.env.NEXT_PUBLIC_LINKEDIN_SIGNUP_CONVERSION_ID || "0") || 0;
const linkedInLeadConversionId = Number(process.env.NEXT_PUBLIC_LINKEDIN_LEAD_CONVERSION_ID || "0") || 0;
const googleAdsSignupConversionLabel = process.env.NEXT_PUBLIC_GOOGLE_ADS_SIGNUP_CONVERSION_LABEL?.trim() || "";
const googleAdsLeadConversionLabel = process.env.NEXT_PUBLIC_GOOGLE_ADS_LEAD_CONVERSION_LABEL?.trim() || "";
const googleAdsCheckoutStartedConversionLabel =
  process.env.NEXT_PUBLIC_GOOGLE_ADS_CHECKOUT_STARTED_CONVERSION_LABEL?.trim() || "";
const googleAdsCheckoutCompletedConversionLabel =
  process.env.NEXT_PUBLIC_GOOGLE_ADS_CHECKOUT_COMPLETED_CONVERSION_LABEL?.trim() || "";
const DEFAULT_CHECKOUT_VALUE = 99;

export function resolveCheckoutStartedConversionValue(value?: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : DEFAULT_CHECKOUT_VALUE;
}

/**
 * checkout_completed fires when the FREE TRIAL starts — no money has moved,
 * so it reports no conversion value by default (trials are not revenue).
 * Real revenue reaches ad networks via the first-paid-invoice relay
 * (billing-conversion-relay). An explicit finite override is still honored.
 */
export function resolveCheckoutCompletedConversionValue(value?: number): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function hasWindow() {
  return typeof window !== "undefined";
}

export type ConversionEvent =
  | "landing_view"
  | "content_view"
  | "page_view"
  | "career_map_lead"
  | "career_map_email_saved"
  | "career_map_signup_clicked"
  | "complete_registration"
  | "lead"
  | "onboarding_start"
  | "quiz_start"
  | "quiz_complete"
  | "onboarding_complete"
  | "checkout_started"
  | "checkout_completed";

type ServerConversionPayload = {
  event: ConversionEvent;
  eventId?: string;
  value?: number;
  currency?: string;
  plan?: string;
  sessionId?: string | null;
  careerCategory?: string;
  score?: number;
  source?: string;
  recommendedPaths?: string[];
  sourceUrl: string;
  visitorId: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  utmContent?: string | null;
  utmTerm?: string | null;
  utmId?: string | null;
  adId?: string | null;
  /** Lets the relay build `fbc` when the `_fbc` cookie is missing (pixel blocked). */
  fbclid?: string | null;
  fbclidCapturedAt?: string | null;
  firstUtmSource?: string | null;
  firstUtmMedium?: string | null;
  firstUtmCampaign?: string | null;
  firstUtmContent?: string | null;
  firstUtmTerm?: string | null;
  landingPath?: string | null;
  paidSource?: string | null;
  gclid?: string | null;
  msclkid?: string | null;
};

function trackXEvent(event: string, params?: Record<string, unknown>) {
  if (!hasWindow() || typeof window.twq !== "function") return;
  try {
    if (params) {
      window.twq("event", event, params);
    } else {
      window.twq("event", event);
    }
  } catch {
    // Ignore X pixel errors.
  }
}

function trackLinkedInConversion(conversionId: number, params?: Record<string, unknown>) {
  if (!conversionId || !hasWindow() || typeof window.lintrk !== "function") return;
  try {
    window.lintrk("track", {
      conversion_id: conversionId,
      ...(params ?? {}),
    });
  } catch {
    // Ignore LinkedIn insight errors.
  }
}

function sendServerConversion(payload: {
  event: ConversionEvent;
  value?: number;
  currency?: string;
  plan?: string;
  eventId?: string;
  sessionId?: string | null;
  careerCategory?: string;
  score?: number;
  source?: string;
  recommendedPaths?: string[];
}) {
  if (!hasWindow()) return;
  const body = buildServerConversionPayload(payload, {
    sourceUrl: window.location.href,
    visitorId: getOrCreateFunnelVisitorId(),
    attribution: readClientAttributionEnvelope(),
  });
  const bodyJson = JSON.stringify(body);

  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([bodyJson], { type: "application/json" });
      if (navigator.sendBeacon("/api/analytics/conversion", blob)) {
        return;
      }
    }
  } catch {
    // Fallback to fetch below.
  }

  void fetch("/api/analytics/conversion", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
    credentials: "same-origin",
    keepalive: true,
    body: bodyJson,
  }).catch(() => {
    // Non-blocking analytics path.
  });
}

function normalizePaidSource(attribution: AttributionEnvelope | null | undefined) {
  const last = attribution?.last;
  const source = (last?.utmSource || "").toLowerCase();

  if (source.includes("linkedin")) return "linkedin";
  if (source === "x" || source.includes("twitter")) return "x";
  if (source.includes("facebook") || source.includes("instagram") || source.includes("meta")) {
    return "facebook";
  }
  if (source.includes("google") || last?.gclid) return "google";
  if (source.includes("bing") || last?.msclkid) return "bing";
  return "unknown";
}

/** Redacts map tokens and drops the fragment before a URL goes to an ad platform. */
export function adSafeSourceUrl(value: string): string {
  return redactPrivatePath(String(value || "").split("#")[0] ?? "");
}

export function buildServerConversionPayload(
  payload: {
    event: ConversionEvent;
    eventId?: string;
    value?: number;
    currency?: string;
    plan?: string;
    sessionId?: string | null;
    careerCategory?: string;
    score?: number;
    source?: string;
    recommendedPaths?: string[];
  },
  context: {
    sourceUrl: string;
    visitorId: string | null;
    attribution: AttributionEnvelope | null | undefined;
  },
): ServerConversionPayload {
  const first = context.attribution?.first;
  const last = context.attribution?.last;

  return {
    ...payload,
    // A /map/{token} URL opens the map: ad platforms only ever see /map/:token.
    sourceUrl: adSafeSourceUrl(context.sourceUrl),
    visitorId: context.visitorId,
    utmSource: last?.utmSource ?? null,
    utmMedium: last?.utmMedium ?? null,
    utmCampaign: last?.utmCampaign ?? null,
    utmContent: last?.utmContent ?? null,
    utmTerm: last?.utmTerm ?? null,
    utmId: last?.utmId ?? first?.utmId ?? null,
    adId: last?.adId ?? first?.adId ?? null,
    fbclid: last?.fbclid ?? first?.fbclid ?? null,
    fbclidCapturedAt: (last?.fbclid ? last?.capturedAt : first?.fbclid ? first?.capturedAt : null) ?? null,
    firstUtmSource: first?.utmSource ?? null,
    firstUtmMedium: first?.utmMedium ?? null,
    firstUtmCampaign: first?.utmCampaign ?? null,
    firstUtmContent: first?.utmContent ?? null,
    firstUtmTerm: first?.utmTerm ?? null,
    landingPath: last?.landingPath ?? null,
    paidSource: normalizePaidSource(context.attribution),
    gclid: last?.gclid ?? first?.gclid ?? null,
    msclkid: last?.msclkid ?? first?.msclkid ?? null,
  };
}

function captureAdMirror(payload: {
  event: ConversionEvent;
  eventId: string;
  sessionId?: string | null;
  careerCategory?: string;
  score?: number;
  source?: string;
  recommendedPaths?: string[];
}) {
  captureAnalyticsEvent("ad_conversion_event", {
    ad_network: "multi",
    conversion_event: payload.event,
    event_id: payload.eventId,
    session_id: payload.sessionId ?? null,
    career_category: payload.careerCategory ?? null,
    score: payload.score ?? null,
    source: payload.source ?? null,
    recommended_paths: payload.recommendedPaths?.join(",") ?? null,
  });
}

export function trackAdCompleteRegistration(input: {
  sessionId?: string | null;
  source?: string;
}) {
  const eventId = createAnalyticsEventId("complete_registration");

  fbCompleteRegistration("clerk", eventId);
  trackGoogleAdsConversion(googleAdsSignupConversionLabel, {
    transactionId: input.sessionId ?? eventId,
  });
  trackXEvent("SignUp", {
    content_name: "signup",
  });
  trackLinkedInConversion(linkedInSignupConversionId, {
    source: input.source ?? "runtime",
  });
  sendServerConversion({
    event: "complete_registration",
    eventId,
    sessionId: input.sessionId ?? null,
    source: input.source,
  });
  captureAdMirror({
    event: "complete_registration",
    eventId,
    sessionId: input.sessionId ?? null,
    source: input.source,
  });
}

export function trackAdLead(input: {
  score: number;
  sessionId?: string | null;
  careerCategory?: string;
  source?: string;
  recommendedPaths?: string[];
  eventId?: string;
}) {
  const eventId = input.eventId ?? createAnalyticsEventId("lead");

  fbQuizComplete(input.score, input.recommendedPaths, eventId);
  trackGoogleAdsConversion(googleAdsLeadConversionLabel, {
    value: input.score,
    currency: "USD",
    transactionId: input.sessionId ?? eventId,
  });
  trackXEvent("Lead", {
    value: input.score,
    currency: "USD",
    content_name: "assessment_complete",
  });
  trackLinkedInConversion(linkedInLeadConversionId, {
    score: input.score,
    source: input.source ?? "onboarding_complete",
  });
  sendServerConversion({
    event: "lead",
    eventId,
    value: input.score,
    currency: "USD",
    score: input.score,
    sessionId: input.sessionId ?? null,
    careerCategory: input.careerCategory,
    source: input.source,
  });
  sendServerConversion({
    event: "quiz_complete",
    eventId: `${eventId}_quiz_complete`,
    value: input.score,
    currency: "USD",
    score: input.score,
    sessionId: input.sessionId ?? null,
    careerCategory: input.careerCategory,
    source: input.source,
    recommendedPaths: input.recommendedPaths,
  });
  captureAdMirror({
    event: "lead",
    eventId,
    sessionId: input.sessionId ?? null,
    careerCategory: input.careerCategory,
    score: input.score,
    source: input.source,
    recommendedPaths: input.recommendedPaths,
  });
  captureAdMirror({
    event: "quiz_complete",
    eventId: `${eventId}_quiz_complete`,
    sessionId: input.sessionId ?? null,
    careerCategory: input.careerCategory,
    score: input.score,
    source: input.source,
    recommendedPaths: input.recommendedPaths,
  });
}

export function trackAdOnboardingStart(input: {
  sessionId?: string | null;
  source?: string;
  careerCategory?: string;
}) {
  const eventId = createAnalyticsEventId("onboarding_start");

  fbOnboardingStart(eventId);
  sendServerConversion({
    event: "onboarding_start",
    eventId,
    sessionId: input.sessionId ?? null,
    careerCategory: input.careerCategory,
    source: input.source,
  });
  captureAdMirror({
    event: "onboarding_start",
    eventId,
    sessionId: input.sessionId ?? null,
    careerCategory: input.careerCategory,
    source: input.source,
  });
}

export function trackAdQuizStart(input: {
  sessionId?: string | null;
  source?: string;
  careerCategory?: string;
}) {
  const eventId = createAnalyticsEventId("quiz_start");

  fbQuizStart(eventId);
  sendServerConversion({
    event: "quiz_start",
    eventId,
    sessionId: input.sessionId ?? null,
    careerCategory: input.careerCategory,
    source: input.source,
  });
  captureAdMirror({
    event: "quiz_start",
    eventId,
    sessionId: input.sessionId ?? null,
    careerCategory: input.careerCategory,
    source: input.source,
  });
}

export function trackAdOnboardingComplete(input: {
  sessionId?: string | null;
  source?: string;
  careerCategory?: string;
  score?: number;
}) {
  const eventId = createAnalyticsEventId("onboarding_complete");

  fbOnboardingComplete(eventId);
  sendServerConversion({
    event: "onboarding_complete",
    eventId,
    sessionId: input.sessionId ?? null,
    careerCategory: input.careerCategory,
    score: input.score,
    source: input.source,
  });
  captureAdMirror({
    event: "onboarding_complete",
    eventId,
    sessionId: input.sessionId ?? null,
    careerCategory: input.careerCategory,
    score: input.score,
    source: input.source,
  });
}

export function trackAdCheckoutStarted(input: {
  sessionId?: string | null;
  source?: string;
  value?: number;
  currency?: string;
  plan?: string | null;
}) {
  const plan = input.plan?.trim() || "career_switch_90d";
  const eventId = input.sessionId?.trim()
    ? `checkout_started_${input.sessionId.trim()}`
    : createAnalyticsEventId("checkout_started");
  const fallbackValue = plan === "month" ? 49.99 : plan === "year" ? 299 : DEFAULT_CHECKOUT_VALUE;
  const value = typeof input.value === "number" && Number.isFinite(input.value) ? input.value : fallbackValue;
  const currency = input.currency?.trim() || "USD";

  fbInitiateCheckout(value, currency, eventId, [plan]);
  trackGa4Event("begin_checkout", {
    value,
    currency,
    transaction_id: input.sessionId ?? eventId,
    plan,
  });
  trackGoogleAdsConversion(googleAdsCheckoutStartedConversionLabel, {
    value,
    currency,
    transactionId: input.sessionId ?? eventId,
  });
  sendServerConversion({
    event: "checkout_started",
    eventId,
    value,
    currency,
    plan,
    sessionId: input.sessionId ?? null,
    source: input.source,
  });
  captureAdMirror({
    event: "checkout_started",
    eventId,
    sessionId: input.sessionId ?? null,
    source: input.source,
  });
}

export function trackAdCheckoutCompleted(input: {
  sessionId?: string | null;
  source?: string;
  value?: number;
  currency?: string;
  planId?: string | null;
}) {
  const planId = input.planId?.trim() || "monthly_subscription";
  const isOneTimePass = planId === "career_switch_90d";
  const cleanSessionId = input.sessionId?.trim() || null;
  const eventId = isOneTimePass
    ? cleanSessionId
      ? `pass_purchase_${cleanSessionId}`
      : createAnalyticsEventId("pass_purchase")
    : cleanSessionId
      ? `checkout_completed_${cleanSessionId}`
      : createAnalyticsEventId("checkout_completed");
  const currency = input.currency?.trim() || "USD";

  if (isOneTimePass) {
    const paidValue = resolveCheckoutCompletedConversionValue(input.value) ?? 99;
    fbPurchase(paidValue, currency, "career_switch_90d", eventId, cleanSessionId ? { order_id: cleanSessionId } : undefined);
    trackGa4Event("purchase", {
      transaction_id: cleanSessionId ?? eventId,
      value: paidValue,
      currency,
      plan: "career_switch_90d",
    });
    trackGoogleAdsConversion(googleAdsCheckoutCompletedConversionLabel, {
      value: paidValue,
      currency,
      transactionId: cleanSessionId ?? eventId,
    });
    captureAdMirror({
      event: "checkout_completed",
      eventId,
      sessionId: cleanSessionId,
      source: input.source,
    });
    return;
  }

  const value = resolveCheckoutCompletedConversionValue(input.value);
  fbStartTrial(value, value === undefined ? undefined : currency, planId, eventId);
  trackGoogleAdsConversion(googleAdsCheckoutCompletedConversionLabel, {
    value,
    currency: value === undefined ? undefined : currency,
    transactionId: cleanSessionId ?? eventId,
  });
  sendServerConversion({
    event: "checkout_completed",
    eventId,
    value,
    currency: value === undefined ? undefined : currency,
    plan: planId,
    sessionId: cleanSessionId,
    source: input.source,
  });
  captureAdMirror({
    event: "checkout_completed",
    eventId,
    sessionId: cleanSessionId,
    source: input.source,
  });
}

/* ---------- career map funnel (2026-11-26) ---------- */

/**
 * Landing page `/` → ViewContent (content_name landing_page), pixel + relay
 * with a shared event id.
 */
export function trackAdLandingView(input: { source?: string } = {}) {
  if (!adTrackingAllowed()) return null;
  const eventId = createAnalyticsEventId("landing_view");
  fbViewContent("landing_page", undefined, eventId);
  sendServerConversion({ event: "landing_view", eventId, source: input.source ?? "home" });
  captureAdMirror({ event: "landing_view", eventId, source: input.source ?? "home" });
  return eventId;
}

/**
 * Key funnel entry views (/map, /remapped/*) → ViewContent on pixel + relay
 * with a shared event id for deduplication.
 */
export function trackAdContentView(input: { contentName: string; source?: string }) {
  if (!adTrackingAllowed()) return null;
  const eventId = createAnalyticsEventId("content_view");
  const isPrivate = typeof window !== "undefined" && isPrivatePixelPath(window.location.pathname);
  if (!isPrivate) {
    fbViewContent(input.contentName, undefined, eventId);
  }
  sendServerConversion({ event: "content_view", eventId, source: input.source ?? input.contentName });
  captureAdMirror({ event: "content_view", eventId, source: input.source ?? input.contentName });
  return eventId;
}

/**
 * A career map was generated → Lead (content_name career_map). Called once,
 * from the /map input flow when POST /api/career-map succeeds — never on the
 * result page, so reloads and visitors on a shared link do not fire it. The
 * pixel and the Conversions API relay share the event id (Meta deduplicates);
 * the Google Ads lead conversion uses it as the transaction id. Nothing about
 * the map (token, text, title) is sent.
 */
export function trackAdCareerMapLead(input: { source?: string; eventId?: string } = {}) {
  if (!adTrackingAllowed()) return null;
  const eventId = input.eventId ?? createAnalyticsEventId("career_map_lead");
  const source = input.source ?? "career_map";

  fbCareerMapLead(eventId);
  trackGoogleAdsConversion(googleAdsLeadConversionLabel, { transactionId: eventId });
  sendServerConversion({ event: "career_map_lead", eventId, source });
  captureAdMirror({ event: "career_map_lead", eventId, source });
  return eventId;
}

/**
 * Email saved on a career map → custom MapEmailSaved. Fires on /map/{token},
 * where a browser pixel hit would carry the token in its URL, so it goes
 * through the Conversions API relay only (URL redacted). No email is sent:
 * the relay does not hash or forward emails for browser events.
 */
export function trackAdCareerMapEmailSaved(input: { emailed?: boolean } = {}) {
  if (!adTrackingAllowed()) return null;
  const eventId = createAnalyticsEventId("career_map_email_saved");
  const source = input.emailed === false ? "email_saved_not_sent" : "email_saved";
  sendServerConversion({ event: "career_map_email_saved", eventId, source });
  captureAdMirror({ event: "career_map_email_saved", eventId, source });
  return eventId;
}

/**
 * Sign-up CTA on a career map → custom MapSignupClicked with the placement.
 * Relay only, for the same reason as MapEmailSaved; the relay uses
 * sendBeacon, so it survives the full navigation to /sign-up.
 */
export function trackAdCareerMapSignupClicked(input: { placement: string }) {
  if (!adTrackingAllowed()) return null;
  const eventId = createAnalyticsEventId("career_map_signup_clicked");
  const source = String(input.placement || "unknown").slice(0, 120);
  sendServerConversion({ event: "career_map_signup_clicked", eventId, source });
  captureAdMirror({ event: "career_map_signup_clicked", eventId, source });
  return eventId;
}

/**
 * Server-side PageView for a page whose browser PageView was skipped because
 * its URL is private (/map/{token}). The relay receives /map/:token.
 */
export function trackAdPrivatePageView(input: { source?: string } = {}) {
  if (!adTrackingAllowed()) return null;
  const eventId = createAnalyticsEventId("page_view");
  sendServerConversion({ event: "page_view", eventId, source: input.source ?? "career_map_page" });
  return eventId;
}

declare global {
  interface Window {
    twq?: (...args: unknown[]) => void;
    lintrk?: (...args: unknown[]) => void;
  }
}
