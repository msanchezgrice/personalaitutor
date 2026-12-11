import { NextRequest } from "next/server";
import { BILLING_CHECKOUT_REMINDER_KEYS } from "@aitutor/shared";
import { z } from "zod";
import { getUserId } from "@/lib/api";
import { extractAttributionFromRequest } from "@/lib/attribution";
import { getAuthSeed } from "@/lib/auth";
import { recordPersistedFunnelEvent } from "@/lib/funnel-events-server";
import { captureServerPosthogEvent } from "@/lib/posthog-server";
import {
  BILLING_PLAN_NOT_OFFERED,
  BILLING_PLAN_NOT_OFFERED_MESSAGE,
  isOfferedCheckoutPlan,
  resolveCheckoutPlan,
} from "@/lib/billing";
import { jsonError, jsonOk } from "@/lib/runtime";
import { createStripeCheckoutSession } from "@/lib/stripe-server";
import { trafficTypeFromRequest, validMetaFbc } from "@/lib/traffic-type";

const bodySchema = z
  .object({
    returnTo: z.string().max(500).optional().nullable(),
    plan: z.enum(["career_switch_90d", "month", "year"]).optional(),
    billingInterval: z.enum(["month", "year"]).optional(),
    visitorId: z.string().max(160).optional().nullable(),
    resumeEmailDeliveryId: z.string().max(200).optional().nullable(),
    resumeEmailCampaignKey: z.enum(BILLING_CHECKOUT_REMINDER_KEYS).optional().nullable(),
  })
  .optional();

function readRequestCookie(req: NextRequest, name: string): string | null {
  const fromCookies = req.cookies?.get?.(name)?.value?.trim();
  if (fromCookies) return fromCookies;
  const header = req.headers?.get?.("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() !== name) continue;
    const raw = part.slice(idx + 1).trim();
    return raw ? decodeURIComponent(raw) : null;
  }
  return null;
}

function firstClientIp(req: NextRequest): string | null {
  const cfIp = req.headers?.get?.("cf-connecting-ip")?.trim();
  const forwardedFor = req.headers?.get?.("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = req.headers?.get?.("x-real-ip")?.trim();
  return cfIp || forwardedFor || realIp || null;
}

export async function POST(req: NextRequest) {
  try {
    const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return jsonError("INVALID_BODY", "Invalid billing checkout payload", 400, {
        issues: parsed.error.issues,
      });
    }

    const seed = await getAuthSeed(req);
    const userId = seed?.userId ?? getUserId(req);
    if (!userId) {
      return jsonError("UNAUTHENTICATED", "Sign in required", 401);
    }

    const plan = resolveCheckoutPlan({
      plan: parsed.data?.plan,
      billingInterval: parsed.data?.billingInterval,
    });
    // The annual plan is retired. "year" is still parsed so an old tab or
    // link gets this clear answer instead of a generic payload error; no
    // client in this app sends it any more. Existing annual subscribers are
    // untouched (webhooks, entitlement and the billing portal).
    if (!isOfferedCheckoutPlan(plan)) {
      return jsonError(BILLING_PLAN_NOT_OFFERED, BILLING_PLAN_NOT_OFFERED_MESSAGE, 400);
    }
    const requestAttribution = extractAttributionFromRequest(req) ?? undefined;
    const trafficType = trafficTypeFromRequest(req);
    const { profile, session } = await createStripeCheckoutSession({
      userId,
      name: seed?.name,
      email: seed?.email ?? null,
      avatarUrl: seed?.avatarUrl ?? null,
      handleBase: seed?.handleBase,
      acquisition: requestAttribution,
      returnTo: parsed.data?.returnTo ?? "/dashboard",
      plan,
      billingInterval: parsed.data?.billingInterval,
      resumeEmailDeliveryId: parsed.data?.resumeEmailDeliveryId ?? null,
      resumeEmailCampaignKey: parsed.data?.resumeEmailCampaignKey ?? null,
      clientUserAgent: req.headers?.get?.("user-agent")?.trim() || null,
      clientIpAddress: firstClientIp(req),
      fbp: readRequestCookie(req, "_fbp"),
      // Stripe metadata values are capped at 500 characters: only a well-formed fbc goes in.
      fbc: validMetaFbc(readRequestCookie(req, "_fbc")),
      trafficType,
    });

    await recordPersistedFunnelEvent({
      eventKey: "billing_checkout_started",
      eventId: session.id,
      occurredAt: new Date().toISOString(),
      visitorId: parsed.data?.visitorId ?? null,
      authUserId: seed?.userId ?? null,
      learnerProfileId: profile.id,
      funnel: "acquisition_activation",
      path: "/dashboard",
      pageUrl: null,
      utmSource: profile.acquisition?.last?.utmSource ?? profile.acquisition?.first?.utmSource ?? null,
      utmMedium: profile.acquisition?.last?.utmMedium ?? profile.acquisition?.first?.utmMedium ?? null,
      utmCampaign: profile.acquisition?.last?.utmCampaign ?? profile.acquisition?.first?.utmCampaign ?? null,
      utmContent: profile.acquisition?.last?.utmContent ?? profile.acquisition?.first?.utmContent ?? null,
      utmTerm: profile.acquisition?.last?.utmTerm ?? profile.acquisition?.first?.utmTerm ?? null,
      firstUtmSource: profile.acquisition?.first?.utmSource ?? null,
      firstUtmMedium: profile.acquisition?.first?.utmMedium ?? null,
      firstUtmCampaign: profile.acquisition?.first?.utmCampaign ?? null,
      firstUtmContent: profile.acquisition?.first?.utmContent ?? null,
      firstUtmTerm: profile.acquisition?.first?.utmTerm ?? null,
      landingPath: profile.acquisition?.last?.landingPath ?? profile.acquisition?.first?.landingPath ?? null,
      firstLandingPath: profile.acquisition?.first?.landingPath ?? null,
      referrer: profile.acquisition?.last?.referrer ?? profile.acquisition?.first?.referrer ?? null,
      firstReferrer: profile.acquisition?.first?.referrer ?? null,
      paidSource: null,
      properties: {
        checkout_session_id: session.id,
        return_to: parsed.data?.returnTo ?? "/dashboard",
        plan,
        billing_interval: plan === "career_switch_90d" ? "one_time_90d" : plan,
        reminder_campaign: parsed.data?.resumeEmailCampaignKey ?? null,
        utm_id: profile.acquisition?.last?.utmId ?? profile.acquisition?.first?.utmId ?? null,
        ad_id: profile.acquisition?.last?.adId ?? profile.acquisition?.first?.adId ?? null,
        ...(trafficType ? { traffic_type: trafficType } : {}),
      },
    });

    await captureServerPosthogEvent({
      event: "billing_checkout_started",
      distinctId: parsed.data?.visitorId?.trim() || seed?.userId || profile.id,
      insertId: `checkout_started_${session.id}`,
      properties: {
        funnel: "acquisition_activation",
        checkout_session_id: session.id,
        learner_profile_id: profile.id,
        return_to: parsed.data?.returnTo ?? "/dashboard",
        plan,
        billing_interval: plan === "career_switch_90d" ? "one_time_90d" : plan,
        utm_source: profile.acquisition?.last?.utmSource ?? profile.acquisition?.first?.utmSource ?? undefined,
        utm_medium: profile.acquisition?.last?.utmMedium ?? profile.acquisition?.first?.utmMedium ?? undefined,
        utm_campaign: profile.acquisition?.last?.utmCampaign ?? profile.acquisition?.first?.utmCampaign ?? undefined,
        utm_content: profile.acquisition?.last?.utmContent ?? profile.acquisition?.first?.utmContent ?? undefined,
        ad_id: profile.acquisition?.last?.adId ?? profile.acquisition?.first?.adId ?? undefined,
        traffic_type: trafficType ?? undefined,
        landing_path: profile.acquisition?.last?.landingPath ?? profile.acquisition?.first?.landingPath ?? undefined,
      },
    });

    return jsonOk({
      sessionId: session.id,
      url: session.url,
      plan,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "UNKNOWN";
    if (reason === "BILLING_SUBSCRIPTION_ALREADY_ACTIVE") {
      return jsonError(
        "BILLING_SUBSCRIPTION_ALREADY_ACTIVE",
        "An active subscription already exists for this account",
        409,
        {
          recoveryAction: "Open the billing portal to manage or change your subscription",
        },
      );
    }
    if (reason === BILLING_PLAN_NOT_OFFERED) {
      return jsonError(BILLING_PLAN_NOT_OFFERED, BILLING_PLAN_NOT_OFFERED_MESSAGE, 400);
    }
    if (reason === "BILLING_CHECKOUT_IN_PROGRESS") {
      return jsonError(
        "BILLING_CHECKOUT_IN_PROGRESS",
        "A checkout session is already starting for this account. Please try again in a moment.",
        409,
      );
    }
    return jsonError("BILLING_CHECKOUT_FAILED", "Unable to start billing checkout", 500, {
      reason,
    });
  }
}
