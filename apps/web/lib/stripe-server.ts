import "server-only";

import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import Stripe from "stripe";
import {
  BILLING_CHECKOUT_REMINDER_KEYS,
  LIFECYCLE_EMAIL_UTM_MEDIUM,
  LIFECYCLE_EMAIL_UTM_SOURCE,
  buildBillingCheckoutReminderEmail,
  buildBillingCheckoutReminderResumeUrl,
  resolveBillingReminderPlan,
  type AcquisitionAttribution,
  type BillingCheckoutReminderKey,
  type BillingSubscription,
} from "@aitutor/shared";
import {
  BILLING_PLAN_NOT_OFFERED,
  CAREER_SWITCH_90D_PLAN,
  billingAccessAllowed,
  billingPassToSubscriptionRecord,
  buildBillingSubscriptionRecord,
  buildCareerSwitchPassRecord,
  buildCheckoutUrls,
  buildStripeCheckoutSessionParams,
  isBillingPassRecord,
  isOfferedCheckoutPlan,
  resolveCheckoutPlan,
  resolveEffectiveBillingEntitlement,
  sanitizeDashboardReturnTo,
  stripeTimestampToIso,
  type BillingInterval,
  type CheckoutPlan,
} from "@/lib/billing";
import {
  claimCheckoutSessionAttempt,
  claimUniqueBillingFunnelEvent,
  findPassByPaymentIntent,
  getRawSubscriptionRecord,
  listBillingPasses,
  markCheckoutSessionStatus,
  readBillingCheckoutSessionRecord,
  revokePassByPaymentIntent,
  saveCheckoutSessionOpen,
  upsertBillingPassRecord,
} from "@/lib/billing-store";
import {
  runtimeClaimStripeWebhookEvent,
  runtimeGetBillingSubscription,
  runtimeGetOrCreateProfile,
  runtimeMarkStripeWebhookEventProcessed,
  runtimeReleaseStripeWebhookEventClaim,
  runtimeUpsertBillingSubscription,
} from "@/lib/runtime";
import { relayFirstPaidInvoiceConversion, relayPaidPassConversion } from "@/lib/billing-conversion-relay";
import { captureServerPosthogEvent } from "@/lib/posthog-server";
import { RESEND_FROM_EMAIL_MISSING_MESSAGE, resolveResendSender } from "@aitutor/shared";
import { BRAND_NAME, getSiteUrl } from "@/lib/site";

const STRIPE_WEBHOOK_EVENTS = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.trial_will_end",
  "invoice.paid",
  "invoice.payment_succeeded",
  "charge.refunded",
  "charge.dispute.created",
]);

let cachedStripe: Stripe | null = null;
let cachedSupabaseAdmin: SupabaseClient | null = null;

function requiredEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name}_MISSING`);
  }
  return value;
}

export { resolveCheckoutPlan, type BillingInterval, type CheckoutPlan };

export function getStripePriceId(planOrInterval: CheckoutPlan = CAREER_SWITCH_90D_PLAN) {
  if (planOrInterval === CAREER_SWITCH_90D_PLAN) {
    return requiredEnv("STRIPE_PRICE_CAREER_SWITCH_90D");
  }
  if (planOrInterval === "year") {
    return requiredEnv("STRIPE_ANNUAL_PRICE_ID");
  }
  return requiredEnv("STRIPE_PRICE_ID");
}

export function getStripeWebhookSecret() {
  return requiredEnv("STRIPE_WEBHOOK_SECRET");
}

export function getStripeServerClient() {
  if (cachedStripe) return cachedStripe;
  cachedStripe = new Stripe(requiredEnv("STRIPE_SECRET_KEY"));
  return cachedStripe;
}

export function getStripeReturnBaseUrl() {
  return getSiteUrl();
}

function getSupabaseAdminOrNull() {
  if (cachedSupabaseAdmin) return cachedSupabaseAdmin;

  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) {
    return null;
  }

  cachedSupabaseAdmin = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cachedSupabaseAdmin;
}

function normalizeCohortValue(value: string | null | undefined) {
  const normalized = String(value || "").trim().toLowerCase();
  return normalized || "unknown";
}

function cohortPaidSource(value: string | null | undefined, gclid?: string | null, msclkid?: string | null) {
  const source = normalizeCohortValue(value);
  if (source.includes("linkedin")) return "linkedin";
  if (source === "x" || source.includes("twitter")) return "x";
  if (source.includes("facebook") || source.includes("instagram") || source.includes("meta")) return "facebook";
  if ((gclid || "").trim() || source.includes("google")) return "google";
  if ((msclkid || "").trim() || source.includes("bing")) return "bing";
  return "unknown";
}

function cohortFields(profile: {
  acquisition?: {
    first?: {
      utmSource?: string;
      utmMedium?: string;
      utmCampaign?: string;
      gclid?: string;
      msclkid?: string;
    };
    last?: {
      utmSource?: string;
      utmMedium?: string;
      utmCampaign?: string;
      gclid?: string;
      msclkid?: string;
    };
  };
}) {
  const last = profile.acquisition?.last;
  const first = profile.acquisition?.first;
  const source = last?.utmSource ?? first?.utmSource ?? null;
  const medium = last?.utmMedium ?? first?.utmMedium ?? null;
  const campaign = last?.utmCampaign ?? first?.utmCampaign ?? null;
  const gclid = last?.gclid ?? first?.gclid ?? null;
  const msclkid = last?.msclkid ?? first?.msclkid ?? null;

  return {
    cohortSource: normalizeCohortValue(source),
    cohortMedium: normalizeCohortValue(medium),
    cohortCampaign: normalizeCohortValue(campaign),
    cohortPaidSource: cohortPaidSource(source, gclid, msclkid),
  };
}

async function cancelQueuedBillingReminderDeliveries(userId: string) {
  const supabase = getSupabaseAdminOrNull();
  if (!supabase) return;

  await supabase
    .from("learner_email_deliveries")
    .update({
      status: "skipped",
      updated_at: new Date().toISOString(),
    })
    .eq("learner_profile_id", userId)
    .in("campaign_key", [...BILLING_CHECKOUT_REMINDER_KEYS])
    .in("status", ["queued", "processing"]);
}

type BillingReminderAcquisition = {
  first?: {
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    gclid?: string;
    msclkid?: string;
  };
  last?: {
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    gclid?: string;
    msclkid?: string;
  };
};

/**
 * The two queued reminder rows for one checkout start. The payload keeps the
 * plan, the trial length the checkout offered and the traffic type, so the
 * worker writes copy for the checkout the person actually left, links back to
 * it, and skips test traffic.
 */
export function buildQueuedBillingReminderRows(input: {
  userId: string;
  learnerName?: string | null;
  recipientEmail: string;
  returnTo?: string | null;
  baseUrl: string;
  plan: CheckoutPlan;
  trialDays: number;
  trafficType?: string | null;
  acquisition?: BillingReminderAcquisition;
  now?: string;
}) {
  const now = input.now ?? new Date().toISOString();
  const cohort = cohortFields({ acquisition: input.acquisition });
  const plan = resolveBillingReminderPlan(input.plan);
  const trafficType = input.trafficType === "qa" ? "qa" : null;
  return BILLING_CHECKOUT_REMINDER_KEYS.map((campaignKey) => {
    const deliveryId = randomUUID();
    const ctaUrl = buildBillingCheckoutReminderResumeUrl({
      baseUrl: input.baseUrl,
      returnTo: input.returnTo,
      deliveryId,
      campaignKey,
      plan,
    });
    const template = buildBillingCheckoutReminderEmail({
      campaignKey,
      learnerName: input.learnerName ?? null,
      resumeUrl: ctaUrl,
      plan,
      trialDays: input.trialDays,
    });

    return {
      id: deliveryId,
      learner_profile_id: input.userId,
      external_user_id: null,
      campaign_key: campaignKey,
      status: "queued",
      recipient_email: input.recipientEmail,
      subject: template.subject,
      provider: "resend",
      provider_message_id: null,
      email_source: LIFECYCLE_EMAIL_UTM_SOURCE,
      email_medium: LIFECYCLE_EMAIL_UTM_MEDIUM,
      email_campaign: campaignKey,
      cohort_source: cohort.cohortSource,
      cohort_medium: cohort.cohortMedium,
      cohort_campaign: cohort.cohortCampaign,
      cohort_paid_source: cohort.cohortPaidSource,
      payload: {
        returnTo: sanitizeDashboardReturnTo(input.returnTo),
        previewText: template.previewText,
        ctaUrl,
        plan,
        trialDays: input.trialDays,
        trafficType,
      },
      sent_at: null,
      updated_at: now,
    };
  });
}

async function replaceQueuedBillingReminderDeliveries(input: Parameters<typeof buildQueuedBillingReminderRows>[0]) {
  const supabase = getSupabaseAdminOrNull();
  if (!supabase) return;

  await cancelQueuedBillingReminderDeliveries(input.userId);

  const rows = buildQueuedBillingReminderRows(input);
  const { error } = await supabase.from("learner_email_deliveries").insert(rows);
  if (error) {
    throw new Error(`BILLING_REMINDER_QUEUE_FAILED:${error.message}`);
  }
}

function resumedFromBillingReminder(input: {
  resumeEmailDeliveryId?: string | null;
  resumeEmailCampaignKey?: BillingCheckoutReminderKey | null;
}) {
  return Boolean(input.resumeEmailDeliveryId?.trim() && input.resumeEmailCampaignKey);
}

function extractCheckoutUtmMetadata(profile: {
  acquisition?: AcquisitionAttribution;
}) {
  const last = profile.acquisition?.last;
  const first = profile.acquisition?.first;
  return {
    utm_source: last?.utmSource ?? first?.utmSource ?? undefined,
    utm_medium: last?.utmMedium ?? first?.utmMedium ?? undefined,
    utm_campaign: last?.utmCampaign ?? first?.utmCampaign ?? undefined,
    utm_content: last?.utmContent ?? first?.utmContent ?? undefined,
    utm_term: last?.utmTerm ?? first?.utmTerm ?? undefined,
    utm_id: last?.utmId ?? first?.utmId ?? undefined,
    ad_id: last?.adId ?? first?.adId ?? undefined,
    landing_path: last?.landingPath ?? first?.landingPath ?? undefined,
  };
}

function isOpenCheckoutSessionReusable(session: Stripe.Checkout.Session | null | undefined): session is Stripe.Checkout.Session {
  if (!session || session.status !== "open" || !session.url) return false;
  if (typeof session.expires_at === "number" && session.expires_at * 1000 <= Date.now() + 60_000) {
    return false;
  }
  return true;
}

async function expireCheckoutSessionSafely(stripe: Stripe, sessionId: string) {
  if (typeof stripe.checkout?.sessions?.expire !== "function") return;
  await stripe.checkout.sessions.expire(sessionId).catch(() => null);
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

export async function createStripeCheckoutSession(input: {
  userId: string;
  name?: string;
  email?: string | null;
  avatarUrl?: string | null;
  handleBase?: string;
  acquisition?: AcquisitionAttribution;
  returnTo?: string | null;
  plan?: CheckoutPlan;
  billingInterval?: BillingInterval;
  resumeEmailDeliveryId?: string | null;
  resumeEmailCampaignKey?: BillingCheckoutReminderKey | null;
  clientUserAgent?: string | null;
  clientIpAddress?: string | null;
  fbp?: string | null;
  fbc?: string | null;
  /** "qa" for test runs (lib/traffic-type.ts): the purchase relay then skips ad platforms. */
  trafficType?: string | null;
}) {
  const plan = resolveCheckoutPlan({
    plan: input.plan,
    billingInterval: input.billingInterval,
  });
  // Retired plans ($299/year) cannot start a new checkout; existing subscribers are unaffected.
  if (!isOfferedCheckoutPlan(plan)) {
    throw new Error(BILLING_PLAN_NOT_OFFERED);
  }
  const profile = await runtimeGetOrCreateProfile({
    userId: input.userId,
    name: input.name,
    email: input.email ?? null,
    avatarUrl: input.avatarUrl ?? null,
    handleBase: input.handleBase,
    acquisition: input.acquisition,
  });
  const [passes, rawBilling, runtimeBilling] = await Promise.all([
    listBillingPasses(profile.id),
    getRawSubscriptionRecord(profile.id),
    runtimeGetBillingSubscription(profile.id),
  ]);
  const effectiveSub = rawBilling ?? runtimeBilling;
  const entitlement = resolveEffectiveBillingEntitlement({
    passes,
    subscription: effectiveSub,
  });
  if (entitlement.accessAllowed) {
    throw new Error("BILLING_SUBSCRIPTION_ALREADY_ACTIVE");
  }

  const stripe = getStripeServerClient();
  const customerId = profile.stripeCustomerId ?? effectiveSub?.stripeCustomerId ?? null;
  let hasPriorSubscription = Boolean(effectiveSub?.stripeSubscriptionId && !isBillingPassRecord(effectiveSub));
  if (!hasPriorSubscription && customerId && typeof stripe.subscriptions?.list === "function") {
    const priorSubs = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 1 }).catch(() => null);
    if (priorSubs?.data?.length) {
      hasPriorSubscription = true;
    }
  }

  const isOneTimePass = plan === CAREER_SWITCH_90D_PLAN;
  const trialDays = isOneTimePass || hasPriorSubscription ? 0 : 7;
  const metadataPlan = isOneTimePass ? CAREER_SWITCH_90D_PLAN : plan === "year" ? "annual_subscription" : "monthly_subscription";

  // Deduplicate / reuse in-flight checkout sessions per user so two tabs cannot double-charge.
  let claim = await claimCheckoutSessionAttempt({ userId: profile.id, plan });
  if (claim.kind === "creating") {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      await sleep(200);
      const polled = await readBillingCheckoutSessionRecord(profile.id);
      if (!polled) {
        claim = await claimCheckoutSessionAttempt({ userId: profile.id, plan });
        break;
      }
      if (polled.status === "open") {
        claim = { kind: "open", record: polled };
        break;
      }
      if (polled.status !== "creating") {
        claim = await claimCheckoutSessionAttempt({ userId: profile.id, plan });
        break;
      }
    }
    if (claim.kind === "creating") {
      throw new Error("BILLING_CHECKOUT_IN_PROGRESS");
    }
  }

  if (claim.kind === "open") {
    const openSessionId = claim.record.stripeCheckoutSessionId;
    const retrieved = openSessionId
      ? await stripe.checkout.sessions
          .retrieve(openSessionId, {
            expand: ["subscription", "payment_intent.latest_charge", "line_items"],
          })
          .catch(() => null)
      : null;

    if (retrieved?.status === "complete") {
      await markCheckoutSessionStatus({
        userId: profile.id,
        status: "completed",
        sessionId: retrieved.id,
      });
      if ((retrieved.mode === "payment" && retrieved.payment_status === "paid") || retrieved.mode === "subscription") {
        await syncBillingFromCheckoutSession({
          userId: profile.id,
          sessionId: retrieved.id,
        }).catch(() => null);
      }
      const [latestPasses, latestRawSub] = await Promise.all([
        listBillingPasses(profile.id),
        getRawSubscriptionRecord(profile.id),
      ]);
      if (resolveEffectiveBillingEntitlement({ passes: latestPasses, subscription: latestRawSub }).accessAllowed) {
        throw new Error("BILLING_SUBSCRIPTION_ALREADY_ACTIVE");
      }
      claim = await claimCheckoutSessionAttempt({ userId: profile.id, plan, forceNewAttempt: true });
    } else if (isOpenCheckoutSessionReusable(retrieved)) {
      if (claim.record.plan === plan) {
        return {
          profile,
          session: retrieved,
          plan,
        };
      }
      await expireCheckoutSessionSafely(stripe, retrieved.id);
      await markCheckoutSessionStatus({ userId: profile.id, status: "expired", sessionId: retrieved.id });
      claim = await claimCheckoutSessionAttempt({ userId: profile.id, plan, forceNewAttempt: true });
    } else {
      await markCheckoutSessionStatus({ userId: profile.id, status: "expired", sessionId: openSessionId });
      claim = await claimCheckoutSessionAttempt({ userId: profile.id, plan, forceNewAttempt: true });
    }
  }

  if (claim.kind !== "claimed") {
    throw new Error("BILLING_CHECKOUT_IN_PROGRESS");
  }

  // Fallback check against Stripe for open sessions belonging to an existing Stripe customer.
  if (customerId && typeof stripe.checkout?.sessions?.list === "function") {
    const openList = await stripe.checkout.sessions.list({ customer: customerId, status: "open", limit: 10 }).catch(() => null);
    for (const candidate of openList?.data ?? []) {
      if (candidate.metadata?.userId?.trim() !== profile.id) continue;
      if (candidate.metadata?.plan?.trim() === metadataPlan && isOpenCheckoutSessionReusable(candidate)) {
        await saveCheckoutSessionOpen({
          userId: profile.id,
          plan,
          sessionId: candidate.id,
          url: candidate.url ?? null,
          expiresAt: stripeTimestampToIso(candidate.expires_at),
          idempotencyKey: claim.record.idempotencyKey,
          attemptSeq: claim.record.attemptSeq,
        });
        return {
          profile,
          session: candidate,
          plan,
        };
      }
      await expireCheckoutSessionSafely(stripe, candidate.id);
    }
  }

  const urls = buildCheckoutUrls({
    appUrl: getStripeReturnBaseUrl(),
    returnTo: input.returnTo,
  });

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.create(
      buildStripeCheckoutSessionParams({
        mode: isOneTimePass ? "payment" : "subscription",
        plan: metadataPlan,
        priceId: getStripePriceId(plan),
        successUrl: urls.successUrl,
        cancelUrl: urls.cancelUrl,
        customerId,
        customerEmail: profile.contactEmail ?? input.email ?? null,
        userId: profile.id,
        trialDays,
        metadata: {
          ...extractCheckoutUtmMetadata(profile),
          client_user_agent: input.clientUserAgent ?? undefined,
          client_ip_address: input.clientIpAddress ?? undefined,
          meta_fbp: input.fbp ?? undefined,
          meta_fbc: input.fbc ?? undefined,
          traffic_type: input.trafficType ?? undefined,
        },
      }),
      { idempotencyKey: claim.record.idempotencyKey },
    );
  } catch (error) {
    await markCheckoutSessionStatus({ userId: profile.id, status: "expired" }).catch(() => null);
    throw error;
  }

  if (!session.url) {
    await markCheckoutSessionStatus({ userId: profile.id, status: "expired" }).catch(() => null);
    throw new Error("STRIPE_CHECKOUT_URL_MISSING");
  }

  await saveCheckoutSessionOpen({
    userId: profile.id,
    plan,
    sessionId: session.id,
    url: session.url,
    expiresAt: stripeTimestampToIso(session.expires_at),
    idempotencyKey: claim.record.idempotencyKey,
    attemptSeq: claim.record.attemptSeq,
  });

  const recipientEmail = profile.contactEmail ?? input.email ?? null;
  if (recipientEmail?.trim() && !resumedFromBillingReminder(input)) {
    await replaceQueuedBillingReminderDeliveries({
      userId: profile.id,
      learnerName: profile.name,
      recipientEmail: recipientEmail.trim(),
      returnTo: input.returnTo,
      baseUrl: getStripeReturnBaseUrl(),
      plan,
      trialDays,
      trafficType: input.trafficType ?? null,
      acquisition: profile.acquisition,
    });
  }

  return {
    profile,
    session,
    plan,
  };
}

export async function createStripePortalSession(input: {
  userId: string;
  name?: string;
  email?: string | null;
  avatarUrl?: string | null;
  handleBase?: string;
  returnTo?: string | null;
}) {
  const profile = await runtimeGetOrCreateProfile({
    userId: input.userId,
    name: input.name,
    email: input.email ?? null,
    avatarUrl: input.avatarUrl ?? null,
    handleBase: input.handleBase,
  });
  const billing = await runtimeGetBillingSubscription(profile.id);
  const customerId = profile.stripeCustomerId ?? billing?.stripeCustomerId ?? null;
  if (!customerId) {
    throw new Error("BILLING_CUSTOMER_NOT_FOUND");
  }

  const stripe = getStripeServerClient();
  return stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: `${getStripeReturnBaseUrl()}${sanitizeDashboardReturnTo(input.returnTo)}`,
  });
}

async function resolveStripeSubscription(
  subscription: string | Stripe.Subscription | null | undefined,
): Promise<Stripe.Subscription> {
  if (subscription && typeof subscription !== "string") {
    return subscription;
  }
  if (!subscription) {
    throw new Error("STRIPE_SUBSCRIPTION_MISSING");
  }
  return getStripeServerClient().subscriptions.retrieve(subscription);
}

export async function syncBillingFromStripeSubscription(input: {
  userId: string;
  subscription: Stripe.Subscription;
  lastWebhookEventId?: string | null;
  lastWebhookReceivedAt?: string | null;
}) {
  const record = buildBillingSubscriptionRecord({
    userId: input.userId,
    lastWebhookEventId: input.lastWebhookEventId ?? null,
    lastWebhookReceivedAt: input.lastWebhookReceivedAt ?? null,
    subscription: input.subscription,
  });

  return runtimeUpsertBillingSubscription(record);
}

function stripeExpandableId(value: string | { id?: string | null } | null | undefined): string | null {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && typeof value.id === "string") return value.id;
  return null;
}

function extractPaidAtUnixFromCheckoutSession(
  session: Stripe.Checkout.Session,
  fallbackUnix?: number | null,
): number {
  const paymentIntent =
    session.payment_intent && typeof session.payment_intent !== "string" ? session.payment_intent : null;
  const latestCharge =
    paymentIntent?.latest_charge && typeof paymentIntent.latest_charge !== "string"
      ? paymentIntent.latest_charge
      : null;
  const candidates = [
    latestCharge?.created,
    paymentIntent?.created,
    fallbackUnix,
    session.created,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "number" && Number.isFinite(candidate) && candidate > 0) {
      return Math.trunc(candidate);
    }
  }
  return Math.floor(Date.now() / 1000);
}

export async function syncBillingFromCheckoutSession(input: {
  userId: string;
  sessionId: string;
  paidAtUnix?: number | null;
  lastWebhookEventId?: string | null;
  lastWebhookReceivedAt?: string | null;
}) {
  const stripe = getStripeServerClient();
  const session = await stripe.checkout.sessions.retrieve(input.sessionId, {
    expand: ["subscription", "payment_intent.latest_charge", "line_items"],
  });

  if (session.mode === "payment") {
    const sessionOwnerId = session.metadata?.userId?.trim() || null;
    if (!sessionOwnerId || sessionOwnerId !== input.userId) {
      throw new Error("STRIPE_SESSION_OWNERSHIP_MISMATCH");
    }
    if (session.payment_status !== "paid") {
      throw new Error("STRIPE_PAYMENT_NOT_PAID");
    }

    const expectedPassPriceId = process.env.STRIPE_PRICE_CAREER_SWITCH_90D?.trim() || null;
    const sessionPriceId = session.line_items?.data?.[0]?.price?.id ?? expectedPassPriceId ?? "";
    const plan = session.metadata?.plan?.trim() || (expectedPassPriceId && sessionPriceId === expectedPassPriceId ? CAREER_SWITCH_90D_PLAN : null);
    if (plan !== CAREER_SWITCH_90D_PLAN) {
      throw new Error("STRIPE_UNSUPPORTED_PAYMENT_PLAN");
    }

    const paidAtUnix = extractPaidAtUnixFromCheckoutSession(session, input.paidAtUnix);
    const paymentIntentId = stripeExpandableId(session.payment_intent);
    const customerId = stripeExpandableId(session.customer);
    const record = buildCareerSwitchPassRecord({
      userId: input.userId,
      checkoutSessionId: session.id,
      paymentIntentId,
      stripeCustomerId: customerId,
      stripePriceId: sessionPriceId,
      paidAtUnixSeconds: paidAtUnix,
      lastWebhookEventId: input.lastWebhookEventId ?? null,
      lastWebhookReceivedAt: input.lastWebhookReceivedAt ?? null,
    });

    const savedPass = await upsertBillingPassRecord({
      userId: input.userId,
      stripeCheckoutSessionId: session.id,
      stripePaymentIntentId: paymentIntentId,
      stripeCustomerId: customerId,
      stripePriceId: sessionPriceId,
      purchasedAt: new Date(paidAtUnix * 1000).toISOString(),
      passExpiresAt: record.passExpiresAt,
      lastWebhookEventId: input.lastWebhookEventId ?? null,
      lastWebhookReceivedAt: input.lastWebhookReceivedAt ?? null,
    });
    await markCheckoutSessionStatus({
      userId: input.userId,
      status: "completed",
      sessionId: session.id,
    }).catch(() => null);

    const profile = await runtimeGetOrCreateProfile({ userId: input.userId });
    try {
      const first = profile.acquisition?.first;
      const last = profile.acquisition?.last;
      // "qa" for test purchases (checkout metadata, lib/traffic-type.ts).
      const passTrafficType = session.metadata?.traffic_type?.trim() === "qa" ? "qa" : null;
      const completedWon = await claimUniqueBillingFunnelEvent({
        eventKey: "billing_checkout_completed",
        eventId: session.id,
        occurredAt: savedPass.purchasedAt,
        authUserId: input.userId === profile.id ? null : input.userId,
        learnerProfileId: profile.id,
        utmSource: last?.utmSource ?? first?.utmSource ?? null,
        utmMedium: last?.utmMedium ?? first?.utmMedium ?? null,
        utmCampaign: last?.utmCampaign ?? first?.utmCampaign ?? null,
        utmContent: last?.utmContent ?? first?.utmContent ?? null,
        utmTerm: last?.utmTerm ?? first?.utmTerm ?? null,
        firstUtmSource: first?.utmSource ?? null,
        firstUtmMedium: first?.utmMedium ?? null,
        firstUtmCampaign: first?.utmCampaign ?? null,
        firstUtmContent: first?.utmContent ?? null,
        firstUtmTerm: first?.utmTerm ?? null,
        landingPath: last?.landingPath ?? first?.landingPath ?? null,
        firstLandingPath: first?.landingPath ?? null,
        referrer: last?.referrer ?? first?.referrer ?? null,
        firstReferrer: first?.referrer ?? null,
        properties: {
          billing_status: savedPass.status,
          plan_type: savedPass.planType,
          stripe_checkout_session_id: savedPass.stripeCheckoutSessionId,
          stripe_customer_id: savedPass.stripeCustomerId,
          utm_id: last?.utmId ?? first?.utmId ?? null,
          ad_id: last?.adId ?? first?.adId ?? null,
          ...(passTrafficType ? { traffic_type: passTrafficType } : {}),
        },
      });
      if (completedWon.won) {
        await captureServerPosthogEvent({
          event: "billing_checkout_completed",
          distinctId: input.userId || profile.id,
          insertId: `checkout_completed_${session.id}`,
          timestamp: savedPass.purchasedAt,
          properties: {
            funnel: "acquisition_activation",
            learner_profile_id: profile.id,
            billing_status: savedPass.status,
            plan_type: savedPass.planType,
            stripe_checkout_session_id: savedPass.stripeCheckoutSessionId,
            stripe_customer_id: savedPass.stripeCustomerId,
            utm_source: last?.utmSource ?? first?.utmSource ?? undefined,
            utm_medium: last?.utmMedium ?? first?.utmMedium ?? undefined,
            utm_campaign: last?.utmCampaign ?? first?.utmCampaign ?? undefined,
            utm_content: last?.utmContent ?? first?.utmContent ?? undefined,
            utm_id: last?.utmId ?? first?.utmId ?? undefined,
            ad_id: last?.adId ?? first?.adId ?? undefined,
            traffic_type: passTrafficType ?? undefined,
            landing_path: last?.landingPath ?? first?.landingPath ?? undefined,
          },
        });
      }
      await relayPaidPassConversion({
        userId: input.userId,
        profile,
        session: {
          id: session.id,
          amountTotal: session.amount_total,
          currency: session.currency,
          paymentStatus: session.payment_status,
          created: session.created,
          paidAtUnix,
          priceId: sessionPriceId,
          paymentIntentId,
          customerEmail: session.customer_details?.email ?? session.customer_email ?? null,
          clientUserAgent: session.metadata?.client_user_agent ?? null,
          clientIpAddress: session.metadata?.client_ip_address ?? null,
          fbp: session.metadata?.meta_fbp ?? null,
          fbc: session.metadata?.meta_fbc ?? null,
          trafficType: session.metadata?.traffic_type ?? null,
        },
        plan,
      });
    } catch (relayError) {
      console.warn(
        "[billing] pass conversion relay failed without affecting entitlement",
        relayError instanceof Error ? relayError.message : "unknown",
      );
    }

    return billingPassToSubscriptionRecord(savedPass);
  }

  if (session.mode !== "subscription") {
    throw new Error("STRIPE_SESSION_NOT_SUBSCRIPTION");
  }

  const subscription = await resolveStripeSubscription(session.subscription);
  const sessionOwnerId = session.metadata?.userId?.trim() || null;
  const subscriptionOwnerId = subscriptionUserIdFromMetadata(subscription);
  const resolvedOwnerId = sessionOwnerId ?? subscriptionOwnerId;
  if (!resolvedOwnerId || resolvedOwnerId !== input.userId) {
    throw new Error("STRIPE_SESSION_OWNERSHIP_MISMATCH");
  }
  if (sessionOwnerId && subscriptionOwnerId && sessionOwnerId !== subscriptionOwnerId) {
    throw new Error("STRIPE_SESSION_OWNERSHIP_MISMATCH");
  }

  await markCheckoutSessionStatus({
    userId: input.userId,
    status: "completed",
    sessionId: session.id,
  }).catch(() => null);

  return syncBillingFromStripeSubscription({
    userId: input.userId,
    subscription,
    lastWebhookEventId: input.lastWebhookEventId ?? null,
    lastWebhookReceivedAt: input.lastWebhookReceivedAt ?? null,
  });
}

export function constructStripeWebhookEvent(body: string, signature: string) {
  return getStripeServerClient().webhooks.constructEvent(body, signature, getStripeWebhookSecret());
}

function subscriptionUserIdFromMetadata(subscription: Stripe.Subscription) {
  const userId = subscription.metadata?.userId?.trim();
  return userId || null;
}

async function withWebhookClaim<T>(input: {
  eventId: string;
  eventType: string;
  userId: string;
  receivedAt: string;
  run: () => Promise<T>;
}) {
  const claimed = await runtimeClaimStripeWebhookEvent({
    eventId: input.eventId,
    eventType: input.eventType,
    userId: input.userId,
  });
  if (!claimed) {
    return null;
  }

  try {
    const result = await input.run();
    await runtimeMarkStripeWebhookEventProcessed({
      eventId: input.eventId,
      userId: input.userId,
      processedAt: input.receivedAt,
    });
    return result;
  } catch (error) {
    await runtimeReleaseStripeWebhookEventClaim(input.eventId);
    throw error;
  }
}

/** The shared sender rule (RESEND_FROM_EMAIL, no fallback to Resend's test sender); null logs the named error. */
function reminderFromAddress(): string | null {
  const sender = resolveResendSender();
  if (sender.ok) return sender.from;
  console.error(`[stripe-webhook] trial reminder email not sent: ${sender.errorCode}. ${RESEND_FROM_EMAIL_MISSING_MESSAGE}`);
  return null;
}

function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatSubscriptionPriceLabel(subscription: Stripe.Subscription): string | null {
  const item = subscription.items?.data?.[0];
  const price = item?.price;
  if (typeof price?.unit_amount !== "number" || !Number.isFinite(price.unit_amount)) {
    return null;
  }
  const currency = (price.currency || "usd").toUpperCase();
  const major = price.unit_amount / 100;
  let formattedAmount: string;
  try {
    formattedAmount = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(major);
  } catch {
    formattedAmount = `$${major.toFixed(2)}`;
  }
  const interval = price.recurring?.interval;
  const intervalCount = price.recurring?.interval_count ?? 1;
  if (!interval) return formattedAmount;
  if (intervalCount > 1) return `${formattedAmount} every ${intervalCount} ${interval}s`;
  return `${formattedAmount}/${interval}`;
}

function computeTrialDaysFromSubscription(subscription: Stripe.Subscription): number | null {
  const trialStart = typeof subscription.trial_start === "number" ? subscription.trial_start : null;
  const trialEnd = typeof subscription.trial_end === "number" ? subscription.trial_end : null;
  if (trialStart === null || trialEnd === null || trialEnd <= trialStart) {
    return null;
  }
  return Math.max(1, Math.round((trialEnd - trialStart) / (24 * 60 * 60)));
}

export async function sendTrialEndingReminderEmail(input: {
  userId: string;
  subscription: Stripe.Subscription;
}): Promise<boolean> {
  try {
    if (
      input.subscription.cancel_at_period_end ||
      input.subscription.status === "canceled" ||
      input.subscription.cancel_at != null ||
      input.subscription.pause_collection != null
    ) {
      return false;
    }

    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey) return false;

    let recipientEmail: string | null = null;
    let learnerName: string | null = null;
    const supabase = getSupabaseAdminOrNull();
    if (supabase) {
      const { data } = await supabase
        .from("learner_profiles")
        .select("name,contact_email")
        .eq("id", input.userId)
        .maybeSingle();
      if (data?.contact_email) recipientEmail = String(data.contact_email).trim();
      if (data?.name) learnerName = String(data.name).trim();
    }

    if (!recipientEmail && typeof input.subscription.customer === "string") {
      try {
        const customer = await getStripeServerClient().customers.retrieve(input.subscription.customer);
        if (!customer.deleted && customer.email) {
          recipientEmail = customer.email.trim();
        }
        if (!learnerName && !customer.deleted && customer.name) {
          learnerName = customer.name.trim();
        }
      } catch {
        // Best effort only.
      }
    }

    if (!recipientEmail) return false;

    const priceLabel = formatSubscriptionPriceLabel(input.subscription);
    const trialDays = computeTrialDaysFromSubscription(input.subscription);
    const trialEndMs =
      typeof input.subscription.trial_end === "number"
        ? input.subscription.trial_end * 1000
        : Date.now() + 3 * 24 * 60 * 60 * 1000;
    const trialEndLabel = new Date(trialEndMs).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
    const dashboardUrl = `${getStripeReturnBaseUrl()}/dashboard`;
    const firstName = learnerName ? learnerName.split(/\s+/)[0] : null;
    const greeting = firstName ? `Hi ${firstName},` : "Hi,";
    const subjectTrialPhrase = trialDays ? `${trialDays}-day ${BRAND_NAME} trial` : `${BRAND_NAME} trial`;
    const bodyTrialPhrase = trialDays ? `${trialDays}-day free trial` : "free trial";
    const subject = `Reminder: your ${subjectTrialPhrase} ends on ${trialEndLabel}`;

    const renewalHtml = priceLabel
      ? `If you stay subscribed, your plan renews at <strong>${escapeHtml(priceLabel)}</strong>. If you cancel before ${escapeHtml(trialEndLabel)}, you pay nothing.`
      : `If you stay subscribed, paid billing begins on <strong>${escapeHtml(trialEndLabel)}</strong>. If you cancel before ${escapeHtml(trialEndLabel)}, you pay nothing.`;
    const renewalText = priceLabel
      ? `If you keep your plan, it renews at ${priceLabel}. Cancel before ${trialEndLabel} and you pay nothing.`
      : `If you keep your plan, paid billing begins on ${trialEndLabel}. Cancel before ${trialEndLabel} and you pay nothing.`;

    const html = `
      <div style="font-family:Inter,Arial,sans-serif;color:#0f172a;background:#f8fafc;padding:24px">
        <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:24px">
          <p style="margin:0 0 10px;color:#475569;">${escapeHtml(greeting)}</p>
          <p style="margin:0 0 12px;line-height:1.6;">
            Your ${escapeHtml(bodyTrialPhrase)} of <strong>${escapeHtml(BRAND_NAME)}</strong> ends on <strong>${escapeHtml(trialEndLabel)}</strong>.
          </p>
          <p style="margin:0 0 16px;line-height:1.6;color:#334155;">
            ${renewalHtml}
          </p>
          <a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;background:#047857;color:#ffffff;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:600;">Manage or cancel subscription</a>
        </div>
      </div>
    `.trim();
    const text = [
      greeting,
      "",
      `Your ${bodyTrialPhrase} of ${BRAND_NAME} ends on ${trialEndLabel}.`,
      renewalText,
      "",
      `Manage or cancel subscription: ${dashboardUrl}`,
    ].join("\n");

    const from = reminderFromAddress();
    if (!from) return false;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [recipientEmail],
        subject,
        html,
        text,
      }),
    });
    return res.ok;
  } catch (error) {
    console.warn("[stripe-webhook] trial reminder email failed", error instanceof Error ? error.message : "unknown");
    return false;
  }
}

export async function handleStripeWebhookEvent(event: Stripe.Event): Promise<BillingSubscription | null> {
  if (!STRIPE_WEBHOOK_EVENTS.has(event.type)) {
    return null;
  }

  const receivedAt = new Date().toISOString();

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const userId = session.metadata?.userId?.trim();
    if (!userId) {
      return null;
    }

    if (session.mode === "payment") {
      if (session.metadata?.plan?.trim() !== CAREER_SWITCH_90D_PLAN || session.payment_status !== "paid") {
        return null;
      }

      return withWebhookClaim({
        eventId: event.id,
        eventType: event.type,
        userId,
        receivedAt,
        run: async () => {
          const synced = await syncBillingFromCheckoutSession({
            userId,
            sessionId: session.id,
            paidAtUnix: event.created,
            lastWebhookEventId: event.id,
            lastWebhookReceivedAt: receivedAt,
          });
          await cancelQueuedBillingReminderDeliveries(userId);
          return synced;
        },
      });
    }

    if (session.mode !== "subscription") {
      return null;
    }

    const subscription = await withWebhookClaim({
      eventId: event.id,
      eventType: event.type,
      userId,
      receivedAt,
      run: async () => {
        const synced = await syncBillingFromCheckoutSession({
          userId,
          sessionId: session.id,
          lastWebhookEventId: event.id,
          lastWebhookReceivedAt: receivedAt,
        });
        await cancelQueuedBillingReminderDeliveries(userId);
        return synced;
      },
    });
    return subscription;
  }

  if (
    event.type === "customer.subscription.created" ||
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted" ||
    event.type === "customer.subscription.trial_will_end"
  ) {
    const subscription = event.data.object as Stripe.Subscription;
    const userId = subscriptionUserIdFromMetadata(subscription);
    if (!userId) {
      return null;
    }

    return withWebhookClaim({
      eventId: event.id,
      eventType: event.type,
      userId,
      receivedAt,
      run: async () => {
        const synced = await syncBillingFromStripeSubscription({
          userId,
          subscription,
          lastWebhookEventId: event.id,
          lastWebhookReceivedAt: receivedAt,
        });
        if (billingAccessAllowed(synced)) {
          await cancelQueuedBillingReminderDeliveries(userId);
        }
        if (event.type === "customer.subscription.trial_will_end") {
          await sendTrialEndingReminderEmail({ userId, subscription });
        }
        return synced;
      },
    });
  }

  if (event.type === "invoice.paid" || event.type === "invoice.payment_succeeded") {
    const invoice = event.data.object as Stripe.Invoice;
    const invoiceSubscription = invoice.parent?.subscription_details?.subscription;
    if (!invoiceSubscription) {
      return null;
    }

    const subscription = await resolveStripeSubscription(invoiceSubscription);
    const userId = subscriptionUserIdFromMetadata(subscription);
    if (!userId) {
      return null;
    }

    return withWebhookClaim({
      eventId: event.id,
      eventType: event.type,
      userId,
      receivedAt,
      run: async () => {
        const synced = await syncBillingFromStripeSubscription({
          userId,
          subscription,
          lastWebhookEventId: event.id,
          lastWebhookReceivedAt: receivedAt,
        });
        if (billingAccessAllowed(synced)) {
          await cancelQueuedBillingReminderDeliveries(userId);
        }

        const profile = await runtimeGetOrCreateProfile({ userId });
        try {
          await relayFirstPaidInvoiceConversion({
            userId,
            profile,
            invoice,
            subscription,
          });
        } catch (relayError) {
          console.warn(
            "[billing] invoice conversion relay failed without affecting entitlement",
            relayError instanceof Error ? relayError.message : "unknown",
          );
        }

        return synced;
      },
    });
  }

  if (event.type === "charge.refunded" || event.type === "charge.dispute.created") {
    let paymentIntentId: string | null = null;
    if (event.type === "charge.refunded") {
      const charge = event.data.object as Stripe.Charge;
      const isFullRefund =
        charge.refunded === true ||
        (typeof charge.amount === "number" &&
          charge.amount > 0 &&
          typeof charge.amount_refunded === "number" &&
          charge.amount_refunded >= charge.amount);
      if (!isFullRefund) {
        return null;
      }
      paymentIntentId = stripeExpandableId(charge.payment_intent);
    } else {
      const dispute = event.data.object as Stripe.Dispute;
      paymentIntentId = stripeExpandableId(dispute.payment_intent);
      if (!paymentIntentId && dispute.charge) {
        if (typeof dispute.charge === "object") {
          paymentIntentId = stripeExpandableId(dispute.charge.payment_intent);
        } else if (typeof dispute.charge === "string") {
          const retrievedCharge = await getStripeServerClient().charges.retrieve(dispute.charge).catch(() => null);
          paymentIntentId = stripeExpandableId(retrievedCharge?.payment_intent);
        }
      }
    }

    if (!paymentIntentId) {
      return null;
    }

    const pass = await findPassByPaymentIntent(paymentIntentId);
    if (!pass) {
      return null;
    }

    return withWebhookClaim({
      eventId: event.id,
      eventType: event.type,
      userId: pass.userId,
      receivedAt,
      run: async () => {
        const revoked = await revokePassByPaymentIntent({
          paymentIntentId,
          reason: event.type,
          revokedAt: receivedAt,
          lastWebhookEventId: event.id,
        });
        await captureServerPosthogEvent({
          event: "billing_pass_revoked",
          distinctId: pass.userId,
          insertId: `pass_revoked_${event.id}`,
          timestamp: receivedAt,
          properties: {
            reason: event.type,
            payment_intent_id: paymentIntentId,
            checkout_session_id: pass.stripeCheckoutSessionId,
          },
        }).catch(() => null);
        return revoked ? billingPassToSubscriptionRecord(revoked) : null;
      },
    });
  }

  return null;
}
