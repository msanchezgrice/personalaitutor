import type { BillingPass, BillingPlanType, BillingSubscription, BillingSubscriptionStatus } from "@aitutor/shared";

export type NormalizedBillingStatus = BillingSubscriptionStatus;

export const CAREER_SWITCH_90D_PLAN = "career_switch_90d" as const;
export const CAREER_SWITCH_90D_DAYS = 90 as const;
export const CAREER_SWITCH_90D_PRICE_USD = 99 as const;

export type BillingInterval = "month" | "year";
export type CheckoutPlan = typeof CAREER_SWITCH_90D_PLAN | BillingInterval;

export function resolveCheckoutPlan(input?: {
  plan?: CheckoutPlan | null;
  billingInterval?: BillingInterval | null;
}): CheckoutPlan {
  if (input?.plan === CAREER_SWITCH_90D_PLAN || input?.plan === "month" || input?.plan === "year") {
    return input.plan;
  }
  if (input?.billingInterval === "year") return "year";
  if (input?.billingInterval === "month") return "month";
  return CAREER_SWITCH_90D_PLAN;
}

/**
 * The $299/year plan is retired: no new annual checkout may be created. "year"
 * stays in the types because existing annual subscribers keep their Stripe
 * subscription (STRIPE_ANNUAL_PRICE_ID), webhooks, entitlement and portal access.
 */
export const RETIRED_CHECKOUT_PLANS: ReadonlySet<CheckoutPlan> = new Set<CheckoutPlan>(["year"]);
export const BILLING_PLAN_NOT_OFFERED = "BILLING_PLAN_NOT_OFFERED" as const;
export const BILLING_PLAN_NOT_OFFERED_MESSAGE =
  "The annual plan is no longer offered. Choose the 90-Day Career Switch ($99 one-time for 90 days) or the monthly plan ($49.99/month with a 7-day trial).";

export function isOfferedCheckoutPlan(plan: CheckoutPlan): boolean {
  return !RETIRED_CHECKOUT_PLANS.has(plan);
}

/** The plans the billing gate can offer. */
export type BillingGatePlan = typeof CAREER_SWITCH_90D_PLAN | "month";

/**
 * Reads `?plan=` for the billing gate. `month` (or its alias `monthly`) picks
 * the monthly plan; `career_switch_90d`, its alias `pass_90d` and anything
 * else (old `plan=year` links included) is the 90-day plan.
 */
export function resolveBillingGatePlanParam(value: string | null | undefined): BillingGatePlan {
  const normalized = String(value ?? "").trim().toLowerCase();
  return normalized === "month" || normalized === "monthly" ? "month" : CAREER_SWITCH_90D_PLAN;
}

const RETIRED_PLAN_PARAMS = new Set(["year", "yearly", "annual"]);

/**
 * `billing_resume=1` starts a checkout on arrival (reminder emails, offer
 * links). A link that asks for the retired annual plan starts nothing: the
 * person sees the plan choice instead.
 */
export function shouldAutoStartBillingResume(input: {
  billingResume: string | null | undefined;
  plan: string | null | undefined;
}): boolean {
  if (input.billingResume !== "1") return false;
  return !RETIRED_PLAN_PARAMS.has(String(input.plan ?? "").trim().toLowerCase());
}

const allowedStatuses = new Set<NormalizedBillingStatus>(["trialing", "active"]);
const knownStatuses = new Set<NormalizedBillingStatus>([
  "none",
  "trialing",
  "active",
  "expired",
  "past_due",
  "canceled",
  "unpaid",
  "incomplete",
  "incomplete_expired",
  "paused",
]);

export function normalizeBillingStatus(status: string | null | undefined): NormalizedBillingStatus {
  const normalized = String(status || "").trim().toLowerCase();
  if (!normalized) return "none";
  return knownStatuses.has(normalized as NormalizedBillingStatus) ? (normalized as NormalizedBillingStatus) : "none";
}

export type BillingAccessCandidate = Pick<
  BillingSubscription,
  "status" | "planType" | "stripeSubscriptionId" | "passExpiresAt" | "currentPeriodEndsAt"
>;

export function isBillingPassRecord(
  record: Pick<BillingSubscription, "planType" | "stripeSubscriptionId"> | null | undefined,
): boolean {
  if (!record) return false;
  if (record.planType === CAREER_SWITCH_90D_PLAN) return true;
  return Boolean(record.stripeSubscriptionId?.startsWith("pass_"));
}

function toNowMs(now: Date | number = Date.now()): number {
  return typeof now === "number" ? now : now.getTime();
}

export function isBillingPassExpired(
  record: Pick<BillingSubscription, "planType" | "stripeSubscriptionId" | "passExpiresAt" | "currentPeriodEndsAt"> | null | undefined,
  now: Date | number = Date.now(),
): boolean {
  if (!isBillingPassRecord(record)) return false;
  const expiresIso = record?.passExpiresAt ?? record?.currentPeriodEndsAt ?? null;
  if (!expiresIso) return true;
  const expiresMs = Date.parse(expiresIso);
  if (!Number.isFinite(expiresMs)) return true;
  return expiresMs <= toNowMs(now);
}

export function resolveEffectiveBillingStatus(
  record: BillingAccessCandidate | null | undefined,
  now: Date | number = Date.now(),
): NormalizedBillingStatus {
  if (!record) return "none";
  const status = normalizeBillingStatus(record.status);
  if (allowedStatuses.has(status) && isBillingPassRecord(record) && isBillingPassExpired(record, now)) {
    return "expired";
  }
  return status;
}

export function billingAccessAllowed(
  statusOrRecord: string | BillingAccessCandidate | null | undefined,
  now: Date | number = Date.now(),
): boolean {
  if (!statusOrRecord) return false;
  if (typeof statusOrRecord === "string") {
    return allowedStatuses.has(normalizeBillingStatus(statusOrRecord));
  }
  if (!allowedStatuses.has(normalizeBillingStatus(statusOrRecord.status))) {
    return false;
  }
  if (isBillingPassRecord(statusOrRecord) && isBillingPassExpired(statusOrRecord, now)) {
    return false;
  }
  return true;
}

export function billingPassToSubscriptionRecord(pass: BillingPass): BillingSubscription {
  return {
    userId: pass.userId,
    stripeCustomerId: pass.stripeCustomerId,
    stripeSubscriptionId: `pass_${pass.stripeCheckoutSessionId}`,
    stripePriceId: pass.stripePriceId,
    status: pass.status === "revoked" ? "canceled" : "active",
    planType: CAREER_SWITCH_90D_PLAN,
    stripeCheckoutSessionId: pass.stripeCheckoutSessionId,
    stripePaymentIntentId: pass.stripePaymentIntentId,
    trialEndsAt: null,
    currentPeriodEndsAt: pass.passExpiresAt,
    passExpiresAt: pass.passExpiresAt,
    cancelAtPeriodEnd: false,
    lastWebhookEventId: pass.lastWebhookEventId ?? null,
    lastWebhookReceivedAt: pass.lastWebhookReceivedAt ?? null,
    createdAt: pass.createdAt,
    updatedAt: pass.updatedAt,
  };
}

export function resolveEffectiveBillingEntitlement(input: {
  passes?: BillingPass[] | null;
  subscription?: BillingSubscription | null;
  now?: Date | number;
}): {
  accessAllowed: boolean;
  status: NormalizedBillingStatus;
  subscription: BillingSubscription | null;
  activePass: BillingPass | null;
  hasActivePass: boolean;
  hasActiveSubscription: boolean;
} {
  const now = input.now ?? Date.now();
  const passes = (input.passes ?? []).slice().sort((left, right) => {
    const expDiff = Date.parse(right.passExpiresAt) - Date.parse(left.passExpiresAt);
    if (Number.isFinite(expDiff) && expDiff !== 0) return expDiff;
    return Date.parse(right.updatedAt) - Date.parse(left.updatedAt);
  });
  const activePass =
    passes.find((pass) => pass.status === "active" && billingAccessAllowed(billingPassToSubscriptionRecord(pass), now)) ??
    null;

  const sub = input.subscription ?? null;
  const hasActiveSubscription = Boolean(sub && billingAccessAllowed(sub, now));

  if (activePass) {
    return {
      accessAllowed: true,
      status: "active",
      subscription: billingPassToSubscriptionRecord(activePass),
      activePass,
      hasActivePass: true,
      hasActiveSubscription,
    };
  }

  if (sub && hasActiveSubscription) {
    return {
      accessAllowed: true,
      status: resolveEffectiveBillingStatus(sub, now),
      subscription: sub,
      activePass: null,
      hasActivePass: false,
      hasActiveSubscription: true,
    };
  }

  const latestPass = passes[0] ?? null;
  if (latestPass && sub) {
    const passTime = Date.parse(latestPass.revokedAt || latestPass.passExpiresAt || latestPass.updatedAt) || 0;
    const subTime = Date.parse(sub.updatedAt || sub.currentPeriodEndsAt || "") || 0;
    if (passTime >= subTime) {
      const passSub = billingPassToSubscriptionRecord(latestPass);
      return {
        accessAllowed: false,
        status: resolveEffectiveBillingStatus(passSub, now),
        subscription: passSub,
        activePass: null,
        hasActivePass: false,
        hasActiveSubscription: false,
      };
    }
  } else if (latestPass) {
    const passSub = billingPassToSubscriptionRecord(latestPass);
    return {
      accessAllowed: false,
      status: resolveEffectiveBillingStatus(passSub, now),
      subscription: passSub,
      activePass: null,
      hasActivePass: false,
      hasActiveSubscription: false,
    };
  }

  if (sub) {
    return {
      accessAllowed: false,
      status: resolveEffectiveBillingStatus(sub, now),
      subscription: sub,
      activePass: null,
      hasActivePass: false,
      hasActiveSubscription: false,
    };
  }

  return {
    accessAllowed: false,
    status: "none",
    subscription: null,
    activePass: null,
    hasActivePass: false,
    hasActiveSubscription: false,
  };
}

export function formatPassExpiryDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function buildBillingGateRedirect(pathnameWithSearch: string) {
  return `/dashboard?billing=required&return_to=${encodeURIComponent(sanitizeDashboardReturnTo(pathnameWithSearch))}`;
}

export function buildOnboardingReportReturnUrl(sessionId?: string | null) {
  const params = new URLSearchParams({ view: "report" });
  const normalizedSessionId = String(sessionId || "").trim();
  if (normalizedSessionId) {
    params.set("sessionId", normalizedSessionId);
  }
  return `/onboarding?${params.toString()}`;
}

/**
 * The billing gate's secondary button. Only learners who came through
 * onboarding have a report to go back to; Career Map visitors go back to their
 * map, and anyone else is offered the free map instead of an empty report.
 */
export function billingGateBackAction(input: { onboardingSessionId?: string | null; careerMapToken?: string | null }): {
  href: string;
  label: string;
} {
  const sessionId = String(input.onboardingSessionId ?? "").trim();
  if (sessionId) return { href: buildOnboardingReportReturnUrl(sessionId), label: "Back to My Report" };
  const token = String(input.careerMapToken ?? "").trim();
  if (token) return { href: `/map/${encodeURIComponent(token)}`, label: "Back to my Career Map" };
  return { href: "/map", label: "Draw my free Career Map" };
}

export function shouldRedirectBlockedDashboardPath(
  pathname: string,
  statusOrBilling: string | BillingAccessCandidate | { accessAllowed: boolean } | null | undefined,
  now: Date | number = Date.now(),
) {
  if (statusOrBilling && typeof statusOrRecordAccessAllowed(statusOrBilling) === "boolean") {
    if (statusOrRecordAccessAllowed(statusOrBilling)) return false;
    return pathname !== "/dashboard";
  }
  if (billingAccessAllowed(statusOrBilling as string | BillingAccessCandidate | null | undefined, now)) return false;
  return pathname !== "/dashboard";
}

function statusOrRecordAccessAllowed(value: unknown): boolean | null {
  if (value && typeof value === "object" && "accessAllowed" in value && typeof (value as { accessAllowed: unknown }).accessAllowed === "boolean") {
    return (value as { accessAllowed: boolean }).accessAllowed;
  }
  return null;
}

export function sanitizeDashboardReturnTo(value: string | null | undefined) {
  const normalized = String(value || "").trim();
  if (!normalized.startsWith("/dashboard") || normalized.startsWith("//")) {
    return "/dashboard";
  }
  return normalized || "/dashboard";
}

export function buildCheckoutUrls(input: { appUrl: string; returnTo?: string | null }) {
  const base = input.appUrl.replace(/\/+$/, "");
  const returnTo = sanitizeDashboardReturnTo(input.returnTo);
  const encodedReturnTo = encodeURIComponent(returnTo);
  return {
    successUrl: `${base}/dashboard?billing=success&session_id={CHECKOUT_SESSION_ID}&return_to=${encodedReturnTo}`,
    cancelUrl: `${base}/dashboard?billing=canceled&return_to=${encodedReturnTo}`,
  };
}

function sanitizeStripeMetadata(input: Record<string, string | null | undefined> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input) return out;
  for (const [key, raw] of Object.entries(input)) {
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    out[key.slice(0, 40)] = trimmed.slice(0, 500);
  }
  return out;
}

export function buildStripeCheckoutSessionParams(input: {
  mode?: "subscription" | "payment";
  plan?: string;
  priceId: string;
  successUrl: string;
  cancelUrl: string;
  customerId?: string | null;
  customerEmail?: string | null;
  userId: string;
  trialDays: number;
  metadata?: Record<string, string | null | undefined>;
}) {
  const mode = input.mode ?? "subscription";
  const sharedMetadata = sanitizeStripeMetadata({
    ...(input.metadata ?? {}),
    userId: input.userId,
    ...(input.plan ? { plan: input.plan } : {}),
  });

  if (mode === "payment") {
    return {
      mode: "payment" as const,
      payment_method_types: ["card", "link"] as Array<"card" | "link">,
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      line_items: [{ price: input.priceId, quantity: 1 }],
      payment_intent_data: {
        metadata: sharedMetadata,
      },
      metadata: sharedMetadata,
      ...(input.customerId
        ? { customer: input.customerId }
        : {
            customer_creation: "always" as const,
            ...(input.customerEmail ? { customer_email: input.customerEmail } : {}),
          }),
    };
  }

  return {
    mode: "subscription" as const,
    payment_method_collection: "always" as const,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    line_items: [{ price: input.priceId, quantity: 1 }],
    subscription_data: {
      ...(input.trialDays > 0 ? { trial_period_days: input.trialDays } : {}),
      metadata: sharedMetadata,
    },
    metadata: sharedMetadata,
    ...(input.customerId ? { customer: input.customerId } : {}),
    ...(!input.customerId && input.customerEmail ? { customer_email: input.customerEmail } : {}),
  };
}

export function computePassExpiryIso(paidAtUnixSeconds: number, days: number = CAREER_SWITCH_90D_DAYS): string {
  const baseMs = Number.isFinite(paidAtUnixSeconds) && paidAtUnixSeconds > 0
    ? paidAtUnixSeconds * 1000
    : Date.now();
  return new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString();
}

export function buildCareerSwitchPassRecord(input: {
  userId: string;
  checkoutSessionId: string;
  paymentIntentId?: string | null;
  stripeCustomerId: string | null;
  stripePriceId: string;
  paidAtUnixSeconds: number;
  lastWebhookEventId?: string | null;
  lastWebhookReceivedAt?: string | null;
}) {
  const expiresAt = computePassExpiryIso(input.paidAtUnixSeconds, CAREER_SWITCH_90D_DAYS);
  const planType: BillingPlanType = CAREER_SWITCH_90D_PLAN;
  return {
    userId: input.userId,
    stripeCustomerId: input.stripeCustomerId,
    stripeSubscriptionId: `pass_${input.checkoutSessionId}`,
    stripePriceId: input.stripePriceId,
    status: "active" as const,
    planType,
    stripeCheckoutSessionId: input.checkoutSessionId,
    stripePaymentIntentId: input.paymentIntentId ?? null,
    trialEndsAt: null,
    currentPeriodEndsAt: expiresAt,
    passExpiresAt: expiresAt,
    cancelAtPeriodEnd: false,
    lastWebhookEventId: input.lastWebhookEventId ?? null,
    lastWebhookReceivedAt: input.lastWebhookReceivedAt ?? null,
  };
}

export function stripeTimestampToIso(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return new Date(value * 1000).toISOString();
}

function stripeIdFromExpandable(value: string | { id?: string | null } | null | undefined) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && typeof value.id === "string") return value.id;
  return null;
}

export function buildBillingSubscriptionRecord(input: {
  userId: string;
  lastWebhookEventId?: string | null;
  lastWebhookReceivedAt?: string | null;
  subscription: {
    id: string;
    customer: string | { id?: string | null } | null;
    status: string | null | undefined;
    cancel_at_period_end?: boolean | null;
    trial_end?: number | null;
    current_period_end?: number | null;
    items?: {
      data?: Array<{
        price?: {
          id?: string | null;
        } | null;
      }>;
    } | null;
  };
}) {
  return {
    userId: input.userId,
    stripeCustomerId: stripeIdFromExpandable(input.subscription.customer),
    stripeSubscriptionId: input.subscription.id,
    stripePriceId: input.subscription.items?.data?.[0]?.price?.id ?? "",
    status: normalizeBillingStatus(input.subscription.status),
    trialEndsAt: stripeTimestampToIso(input.subscription.trial_end),
    currentPeriodEndsAt: stripeTimestampToIso(input.subscription.current_period_end),
    cancelAtPeriodEnd: Boolean(input.subscription.cancel_at_period_end),
    lastWebhookEventId: input.lastWebhookEventId ?? null,
    lastWebhookReceivedAt: input.lastWebhookReceivedAt ?? null,
  };
}
