import { NextRequest } from "next/server";
import { z } from "zod";
import { redactPrivatePath } from "@/lib/attribution";
import { jsonError, jsonOk } from "@/lib/runtime";
import { hasGpcSignal } from "@/lib/privacy-signals";
import { QA_TRAFFIC_TYPE, metaFbcFromFbclid, trafficTypeFromRequest, validMetaFbc } from "@/lib/traffic-type";

const conversionEventSchema = z.enum([
  "landing_view",
  "content_view",
  "page_view",
  "career_map_lead",
  "career_map_email_saved",
  "career_map_signup_clicked",
  "complete_registration",
  "lead",
  "onboarding_start",
  "quiz_start",
  "quiz_complete",
  "onboarding_complete",
  "checkout_started",
  "checkout_completed",
]);

const schema = z.object({
  event: conversionEventSchema,
  eventId: z.string().max(160).optional(),
  source: z.string().max(120).optional(),
  sourceUrl: z.string().url().optional(),
  visitorId: z.string().max(160).nullable().optional(),
  value: z.number().finite().optional(),
  currency: z.string().max(10).optional(),
  plan: z.string().max(80).optional(),
  sessionId: z.string().max(80).nullable().optional(),
  careerCategory: z.string().max(80).optional(),
  score: z.number().finite().optional(),
  recommendedPaths: z.array(z.string().max(80)).max(10).optional(),
  utmSource: z.string().max(240).nullable().optional(),
  utmMedium: z.string().max(240).nullable().optional(),
  utmCampaign: z.string().max(240).nullable().optional(),
  utmContent: z.string().max(240).nullable().optional(),
  utmTerm: z.string().max(240).nullable().optional(),
  utmId: z.string().max(120).nullable().optional(),
  adId: z.string().max(120).nullable().optional(),
  // Long values are accepted here and dropped by metaFbcFromFbclid, never truncated.
  fbclid: z.string().max(2000).nullable().optional(),
  fbclidCapturedAt: z.string().max(40).nullable().optional(),
  firstUtmSource: z.string().max(240).nullable().optional(),
  firstUtmMedium: z.string().max(240).nullable().optional(),
  firstUtmCampaign: z.string().max(240).nullable().optional(),
  firstUtmContent: z.string().max(240).nullable().optional(),
  firstUtmTerm: z.string().max(240).nullable().optional(),
  landingPath: z.string().max(240).nullable().optional(),
  paidSource: z.string().max(120).nullable().optional(),
  gclid: z.string().max(240).nullable().optional(),
  msclkid: z.string().max(240).nullable().optional(),
});

type ConversionEvent = z.infer<typeof conversionEventSchema>;

type RelayResult = {
  provider: "meta" | "google" | "linkedin" | "x";
  delivered: boolean;
  status?: number;
  reason?: string;
};

/** Meta event name for each relayed event. */
function eventName(event: ConversionEvent) {
  switch (event) {
    case "landing_view":
    case "content_view":
      return "ViewContent";
    case "page_view":
      return "PageView";
    case "career_map_lead":
      return "Lead";
    case "career_map_email_saved":
      return "MapEmailSaved";
    case "career_map_signup_clicked":
      return "MapSignupClicked";
    case "complete_registration":
      return "CompleteRegistration";
    case "lead":
      return "Lead";
    case "onboarding_start":
      return "OnboardingStart";
    case "quiz_start":
      return "QuizStart";
    case "quiz_complete":
      return "QuizComplete";
    case "onboarding_complete":
      return "OnboardingComplete";
    case "checkout_started":
      return "InitiateCheckout";
    case "checkout_completed":
      // Checkout completion starts the 7-day free trial (no charge yet). The
      // first paid invoice is reported as Purchase by billing-conversion-relay.
      return "StartTrial";
  }
}

/** Map tokens never leave the server: /map/abc… → /map/:token, no fragment. */
function adSafeUrl(value: string | null | undefined) {
  if (!value) return undefined;
  return redactPrivatePath(value.split("#")[0] ?? "");
}

function providerSupportsEvent(provider: "meta" | "google" | "linkedin" | "x", event: ConversionEvent) {
  if (provider === "meta" || provider === "google") return true;
  return event === "complete_registration" || event === "lead";
}

function firstClientIp(req: NextRequest) {
  const forwardedFor = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = req.headers.get("x-real-ip")?.trim();
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  return cfIp || forwardedFor || realIp || undefined;
}

async function relayMeta(payload: z.infer<typeof schema>, req: NextRequest): Promise<RelayResult> {
  const pixelId = process.env.META_PIXEL_ID?.trim() || process.env.NEXT_PUBLIC_FB_PIXEL_ID?.trim();
  const token = process.env.META_CONVERSIONS_ACCESS_TOKEN?.trim();
  if (!pixelId || !token) {
    return { provider: "meta", delivered: false, reason: "MISSING_CONFIG" };
  }

  const body = {
    data: [
      {
        event_name: eventName(payload.event),
        event_time: Math.floor(Date.now() / 1000),
        action_source: "website",
        event_id: payload.eventId ?? `${payload.event}_${Date.now()}`,
        event_source_url: adSafeUrl(payload.sourceUrl),
        custom_data: {
          currency: payload.currency ?? "USD",
          value: payload.value,
          ...(payload.plan ? { content_type: "product", content_ids: [payload.plan], plan: payload.plan } : {}),
          session_id: payload.sessionId ?? undefined,
          score: payload.score,
          career_category: payload.careerCategory,
          recommended_paths: payload.recommendedPaths?.join(",") ?? undefined,
          source: payload.source,
          visitor_id: payload.visitorId ?? undefined,
          utm_source: payload.utmSource ?? undefined,
          utm_medium: payload.utmMedium ?? undefined,
          utm_campaign: payload.utmCampaign ?? undefined,
          utm_content: payload.utmContent ?? undefined,
          utm_term: payload.utmTerm ?? undefined,
          utm_id: payload.utmId ?? undefined,
          ad_id: payload.adId ?? undefined,
          first_utm_source: payload.firstUtmSource ?? undefined,
          first_utm_medium: payload.firstUtmMedium ?? undefined,
          first_utm_campaign: payload.firstUtmCampaign ?? undefined,
          first_utm_content: payload.firstUtmContent ?? undefined,
          first_utm_term: payload.firstUtmTerm ?? undefined,
          landing_path: adSafeUrl(payload.landingPath),
          paid_source: payload.paidSource ?? undefined,
        },
        user_data: {
          client_ip_address: firstClientIp(req),
          client_user_agent: req.headers.get("user-agent") ?? undefined,
          // The pixel's _fbc cookie first; else rebuild it from the stored click id.
          fbc:
            validMetaFbc(req.cookies.get("_fbc")?.value) ??
            metaFbcFromFbclid(payload.fbclid, payload.fbclidCapturedAt ? Date.parse(payload.fbclidCapturedAt) : Date.now()) ??
            undefined,
          fbp: req.cookies.get("_fbp")?.value ?? undefined,
        },
      },
    ],
  };

  const res = await fetch(`https://graph.facebook.com/v19.0/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(token)}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });

  return {
    provider: "meta",
    delivered: res.ok,
    status: res.status,
    reason: res.ok ? undefined : "META_RELAY_FAILED",
  };
}

function googleAdsConversionActionForEvent(event: ConversionEvent) {
  switch (event) {
    case "complete_registration":
      return process.env.GOOGLE_ADS_COMPLETE_REGISTRATION_CONVERSION_ACTION?.trim();
    case "lead":
    case "career_map_lead":
      return process.env.GOOGLE_ADS_LEAD_CONVERSION_ACTION?.trim();
    case "checkout_started":
      return process.env.GOOGLE_ADS_CHECKOUT_STARTED_CONVERSION_ACTION?.trim();
    case "checkout_completed":
      return process.env.GOOGLE_ADS_CHECKOUT_COMPLETED_CONVERSION_ACTION?.trim();
    default:
      return null;
  }
}

function normalizeGoogleAdsCustomerId(value: string | null | undefined) {
  const digits = String(value || "").replace(/\D+/g, "");
  return digits || null;
}

function formatGoogleAdsDateTime(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absoluteMinutes = Math.abs(offsetMinutes);
  const offsetHours = String(Math.floor(absoluteMinutes / 60)).padStart(2, "0");
  const offsetRemainderMinutes = String(absoluteMinutes % 60).padStart(2, "0");
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}${sign}${offsetHours}:${offsetRemainderMinutes}`;
}

async function relayGoogleAds(payload: z.infer<typeof schema>): Promise<RelayResult> {
  if (!providerSupportsEvent("google", payload.event)) {
    return { provider: "google", delivered: false, reason: "UNSUPPORTED_EVENT" };
  }

  const customerId = normalizeGoogleAdsCustomerId(process.env.GOOGLE_ADS_CUSTOMER_ID);
  const developerToken = process.env.GOOGLE_ADS_DEVELOPER_TOKEN?.trim();
  const clientId = process.env.GOOGLE_ADS_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_ADS_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_ADS_REFRESH_TOKEN?.trim();
  const loginCustomerId = normalizeGoogleAdsCustomerId(process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID);
  const conversionAction = googleAdsConversionActionForEvent(payload.event);
  const apiVersion = process.env.GOOGLE_ADS_API_VERSION?.trim() || "v22";

  if (!customerId || !developerToken || !clientId || !clientSecret || !refreshToken || !conversionAction) {
    return { provider: "google", delivered: false, reason: "MISSING_CONFIG" };
  }

  if (!payload.gclid?.trim()) {
    return { provider: "google", delivered: false, reason: "MISSING_CLICK_ID" };
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!tokenRes.ok) {
    return {
      provider: "google",
      delivered: false,
      status: tokenRes.status,
      reason: "GOOGLE_TOKEN_FAILED",
    };
  }

  const tokenPayload = await tokenRes.json().catch(() => null) as { access_token?: string } | null;
  const accessToken = tokenPayload?.access_token?.trim();
  if (!accessToken) {
    return {
      provider: "google",
      delivered: false,
      reason: "GOOGLE_TOKEN_MISSING",
    };
  }

  const uploadRes = await fetch(
    `https://googleads.googleapis.com/${encodeURIComponent(apiVersion)}/customers/${encodeURIComponent(customerId)}:uploadClickConversions`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
        "developer-token": developerToken,
        ...(loginCustomerId ? { "login-customer-id": loginCustomerId } : {}),
      },
      body: JSON.stringify({
        conversions: [
          {
            conversionAction: conversionAction,
            gclid: payload.gclid.trim(),
            conversionDateTime: formatGoogleAdsDateTime(new Date()),
            conversionValue:
              typeof payload.value === "number" && Number.isFinite(payload.value)
                ? payload.value
                : 1,
            currencyCode: payload.currency ?? "USD",
            orderId: payload.sessionId ?? payload.eventId ?? undefined,
          },
        ],
        partialFailure: false,
        validateOnly: false,
      }),
    },
  );

  return {
    provider: "google",
    delivered: uploadRes.ok,
    status: uploadRes.status,
    reason: uploadRes.ok ? undefined : "GOOGLE_RELAY_FAILED",
  };
}

async function relayGenericProvider(
  provider: "linkedin" | "x",
  payload: z.infer<typeof schema>,
): Promise<RelayResult> {
  if (!providerSupportsEvent(provider, payload.event)) {
    return { provider, delivered: false, reason: "UNSUPPORTED_EVENT" };
  }

  const endpointEnv = provider === "linkedin" ? "LINKEDIN_CONVERSIONS_API_URL" : "X_CONVERSIONS_API_URL";
  const tokenEnv = provider === "linkedin" ? "LINKEDIN_CONVERSIONS_API_TOKEN" : "X_CONVERSIONS_API_TOKEN";

  const endpoint = process.env[endpointEnv]?.trim();
  const token = process.env[tokenEnv]?.trim();
  if (!endpoint || !token) {
    return { provider, delivered: false, reason: "MISSING_CONFIG" };
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      event: payload.event,
      eventId: payload.eventId ?? `${payload.event}_${Date.now()}`,
      source: payload.source,
      sourceUrl: adSafeUrl(payload.sourceUrl),
      value: payload.value,
      currency: payload.currency ?? "USD",
      sessionId: payload.sessionId,
      visitorId: payload.visitorId,
      score: payload.score,
      careerCategory: payload.careerCategory,
      timestamp: new Date().toISOString(),
      utmSource: payload.utmSource,
      utmMedium: payload.utmMedium,
      utmCampaign: payload.utmCampaign,
      utmContent: payload.utmContent,
      utmTerm: payload.utmTerm,
      firstUtmSource: payload.firstUtmSource,
      firstUtmMedium: payload.firstUtmMedium,
      firstUtmCampaign: payload.firstUtmCampaign,
      firstUtmContent: payload.firstUtmContent,
      firstUtmTerm: payload.firstUtmTerm,
      landingPath: adSafeUrl(payload.landingPath),
      paidSource: payload.paidSource,
      gclid: payload.gclid,
      msclkid: payload.msclkid,
    }),
  });

  return {
    provider,
    delivered: res.ok,
    status: res.status,
    reason: res.ok ? undefined : `${provider.toUpperCase()}_RELAY_FAILED`,
  };
}

export async function POST(req: NextRequest) {
  try {
    const parsed = schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return jsonError("INVALID_BODY", "Invalid conversion payload", 400, {
        issues: parsed.error.issues,
      });
    }

    const payload = parsed.data;
    // Global Privacy Control: the browser opted out of sharing, so nothing is relayed.
    if (hasGpcSignal(req.headers)) {
      return jsonOk({ event: payload.event, relays: [], skipped: "GLOBAL_PRIVACY_CONTROL" });
    }
    // QA runs (?pb_traffic_type=qa, cookie set by the proxy) never reach ad platforms.
    if (trafficTypeFromRequest(req) === QA_TRAFFIC_TYPE) {
      return jsonOk({ event: payload.event, relays: [], skipped: "QA_TRAFFIC" });
    }
    const [meta, google, linkedin, x] = await Promise.all([
      relayMeta(payload, req),
      relayGoogleAds(payload),
      relayGenericProvider("linkedin", payload),
      relayGenericProvider("x", payload),
    ]);

    return jsonOk({
      event: payload.event,
      relays: [meta, google, linkedin, x],
    });
  } catch (error) {
    return jsonError("CONVERSION_RELAY_FAILED", "Failed to relay conversion event", 500, {
      reason: error instanceof Error ? error.message : "UNKNOWN",
    });
  }
}
