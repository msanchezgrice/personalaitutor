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
  type AcquisitionAttribution,
  type BillingCheckoutReminderKey,
  type BillingSubscription,
} from "@aitutor/shared";
import {
  CAREER_SWITCH_90D_PLAN,
  billingAccessAllowed,
  buildBillingSubscriptionRecord,
  buildCareerSwitchPassRecord,
  buildCheckoutUrls,
  buildStripeCheckoutSessionParams,
  isBillingPassRecord,
  resolveCheckoutPlan,
  sanitizeDashboardReturnTo,
  type BillingInterval,
  type CheckoutPlan,
} from "@/lib/billing";
import {
  runtimeClaimStripeWebhookEvent,
  runtimeGetBillingSubscription,
  runtimeGetOrCreateProfile,
  runtimeMarkStripeWebhookEventProcessed,
  runtimeReleaseStripeWebhookEventClaim,
  runtimeUpsertBillingSubscription,
} from "@/lib/runtime";
import { relayFirstPaidInvoiceConversion, relayPaidPassConversion } from "@/lib/billing-conversion-relay";
import { BRAND_NAME, getSiteUrl } from "@/lib/site";

const STRIPE_WEBHOOK_EVENTS = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.trial_will_end",
  "invoice.paid",
  "invoice.payment_succeeded",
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

async function replaceQueuedBillingReminderDeliveries(input: {
  userId: string;
  learnerName?: string | null;
  recipientEmail: string;
  returnTo?: string | null;
  baseUrl: string;
  plan?: CheckoutPlan;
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
  const supabase = getSupabaseAdminOrNull();
  if (!supabase) return;

  await cancelQueuedBillingReminderDeliveries(input.userId);

  const now = new Date().toISOString();
  const cohort = cohortFields({ acquisition: input.acquisition });
  const rows = BILLING_CHECKOUT_REMINDER_KEYS.map((campaignKey) => {
    const deliveryId = randomUUID();
    const ctaUrl = buildBillingCheckoutReminderResumeUrl({
      baseUrl: input.baseUrl,
      returnTo: input.returnTo,
      deliveryId,
      campaignKey,
    });
    const template = buildBillingCheckoutReminderEmail({
      campaignKey,
      learnerName: input.learnerName ?? null,
      resumeUrl: ctaUrl,
      plan: input.plan,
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
      },
      sent_at: null,
      updated_at: now,
    };
  });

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
    landing_path: last?.landingPath ?? first?.landingPath ?? undefined,
  };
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
}) {
  const plan = resolveCheckoutPlan({
    plan: input.plan,
    billingInterval: input.billingInterval,
  });
  const profile = await runtimeGetOrCreateProfile({
    userId: input.userId,
    name: input.name,
    email: input.email ?? null,
    avatarUrl: input.avatarUrl ?? null,
    handleBase: input.handleBase,
    acquisition: input.acquisition,
  });
  const billing = await runtimeGetBillingSubscription(profile.id);
  if (billing && billingAccessAllowed(billing)) {
    throw new Error("BILLING_SUBSCRIPTION_ALREADY_ACTIVE");
  }
  const hasPriorSubscription = Boolean(billing?.stripeSubscriptionId && !isBillingPassRecord(billing));
  const customerId = profile.stripeCustomerId ?? billing?.stripeCustomerId ?? null;
  const urls = buildCheckoutUrls({
    appUrl: getStripeReturnBaseUrl(),
    returnTo: input.returnTo,
  });
  const stripe = getStripeServerClient();

  const isOneTimePass = plan === CAREER_SWITCH_90D_PLAN;
  const session = await stripe.checkout.sessions.create(
    buildStripeCheckoutSessionParams({
      mode: isOneTimePass ? "payment" : "subscription",
      plan: isOneTimePass ? CAREER_SWITCH_90D_PLAN : plan === "year" ? "annual_subscription" : "monthly_subscription",
      priceId: getStripePriceId(plan),
      successUrl: urls.successUrl,
      cancelUrl: urls.cancelUrl,
      customerId,
      customerEmail: profile.contactEmail ?? input.email ?? null,
      userId: profile.id,
      trialDays: isOneTimePass || hasPriorSubscription ? 0 : 7,
      metadata: extractCheckoutUtmMetadata(profile),
    }),
  );

  if (!session.url) {
    throw new Error("STRIPE_CHECKOUT_URL_MISSING");
  }

  const recipientEmail = profile.contactEmail ?? input.email ?? null;
  if (recipientEmail?.trim() && !resumedFromBillingReminder(input)) {
    await replaceQueuedBillingReminderDeliveries({
      userId: profile.id,
      learnerName: profile.name,
      recipientEmail: recipientEmail.trim(),
      returnTo: input.returnTo,
      baseUrl: getStripeReturnBaseUrl(),
      plan,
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

    const synced = await runtimeUpsertBillingSubscription(record);
    const profile = await runtimeGetOrCreateProfile({ userId: input.userId });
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
      },
      plan,
    });
    return synced;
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

function reminderFromAddress() {
  const configured = process.env.RESEND_FROM_EMAIL?.trim();
  if (configured) return configured;
  return `${BRAND_NAME} <onboarding@resend.dev>`;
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

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: reminderFromAddress(),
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
        await relayFirstPaidInvoiceConversion({
          userId,
          profile,
          invoice,
          subscription,
        });

        return synced;
      },
    });
  }

  return null;
}
