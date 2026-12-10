import { NextRequest } from "next/server";
import { BILLING_CHECKOUT_REMINDER_KEYS } from "@aitutor/shared";
import { z } from "zod";
import { getUserId } from "@/lib/api";
import { extractAttributionFromRequest } from "@/lib/attribution";
import { getAuthSeed } from "@/lib/auth";
import { recordPersistedFunnelEvent } from "@/lib/funnel-events-server";
import { captureServerPosthogEvent } from "@/lib/posthog-server";
import { resolveCheckoutPlan } from "@/lib/billing";
import { jsonError, jsonOk } from "@/lib/runtime";
import { createStripeCheckoutSession } from "@/lib/stripe-server";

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
    const requestAttribution = extractAttributionFromRequest(req) ?? undefined;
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
    return jsonError("BILLING_CHECKOUT_FAILED", "Unable to start billing checkout", 500, {
      reason,
    });
  }
}
