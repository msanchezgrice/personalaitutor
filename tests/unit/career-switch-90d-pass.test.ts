import { readFileSync } from "node:fs";
import path from "node:path";
import React, { createElement } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { EXAMPLE_CAREER_MAP, type BillingPass, type BillingSubscription, type UserProfile } from "@aitutor/shared";
import { getBillingPasses, getBillingSubscription, resetStateForTests, upsertBillingSubscription } from "../../packages/shared/src/store";

(globalThis as { React?: typeof React }).React = React;

const {
  mockRuntimeClaimStripeWebhookEvent,
  mockRuntimeGetBillingSubscription,
  mockRuntimeGetOrCreateProfile,
  mockRuntimeMarkStripeWebhookEventProcessed,
  mockRuntimeReleaseStripeWebhookEventClaim,
  mockRuntimeUpsertBillingSubscription,
  mockRelayFirstPaidInvoiceConversion,
  mockRelayPaidPassConversion,
  mockStripeChargeRetrieve,
  mockStripeCheckoutCreate,
  mockStripeCheckoutExpire,
  mockStripeCheckoutList,
  mockStripeCheckoutRetrieve,
} = vi.hoisted(() => ({
  mockRuntimeClaimStripeWebhookEvent: vi.fn(),
  mockRuntimeGetBillingSubscription: vi.fn(),
  mockRuntimeGetOrCreateProfile: vi.fn(),
  mockRuntimeMarkStripeWebhookEventProcessed: vi.fn(),
  mockRuntimeReleaseStripeWebhookEventClaim: vi.fn(),
  mockRuntimeUpsertBillingSubscription: vi.fn(),
  mockRelayFirstPaidInvoiceConversion: vi.fn(),
  mockRelayPaidPassConversion: vi.fn(),
  mockStripeChargeRetrieve: vi.fn(),
  mockStripeCheckoutCreate: vi.fn(),
  mockStripeCheckoutExpire: vi.fn(),
  mockStripeCheckoutList: vi.fn(),
  mockStripeCheckoutRetrieve: vi.fn(),
}));

vi.mock("../../apps/web/node_modules/next/navigation.js", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

vi.mock("next/script", () => ({ default: () => null }));

vi.mock("@/lib/runtime", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../apps/web/lib/runtime")>();
  return {
    ...actual,
    runtimeClaimStripeWebhookEvent: mockRuntimeClaimStripeWebhookEvent,
    runtimeGetBillingSubscription: mockRuntimeGetBillingSubscription,
    runtimeGetOrCreateProfile: mockRuntimeGetOrCreateProfile,
    runtimeMarkStripeWebhookEventProcessed: mockRuntimeMarkStripeWebhookEventProcessed,
    runtimeReleaseStripeWebhookEventClaim: mockRuntimeReleaseStripeWebhookEventClaim,
    runtimeUpsertBillingSubscription: mockRuntimeUpsertBillingSubscription,
  };
});

const { mockCaptureServerPosthog } = vi.hoisted(() => ({ mockCaptureServerPosthog: vi.fn() }));
vi.mock("@/lib/posthog-server", () => ({ captureServerPosthogEvent: mockCaptureServerPosthog }));

vi.mock("@/lib/billing-conversion-relay", () => ({
  relayFirstPaidInvoiceConversion: mockRelayFirstPaidInvoiceConversion,
  relayPaidPassConversion: mockRelayPaidPassConversion,
}));

vi.mock("@/lib/analytics", () => ({
  captureAnalyticsEvent: vi.fn(),
  createAnalyticsEventId: (prefix: string) => `${prefix}_test_id`,
  getOrCreateFunnelVisitorId: () => "visitor_pass_test",
}));

import {
  CAREER_SWITCH_90D_DAYS,
  CAREER_SWITCH_90D_PLAN,
  billingAccessAllowed,
  buildCareerSwitchPassRecord,
  buildStripeCheckoutSessionParams,
  computePassExpiryIso,
  formatPassExpiryDate,
  resolveCheckoutPlan,
  resolveEffectiveBillingEntitlement,
  resolveEffectiveBillingStatus,
  shouldRedirectBlockedDashboardPath,
} from "@/lib/billing";
import { trackAdCheckoutCompleted, trackAdCheckoutStarted } from "@/lib/ad-conversions";
import {
  createStripeCheckoutSession,
  getStripeServerClient,
  handleStripeWebhookEvent,
  syncBillingFromCheckoutSession,
} from "../../apps/web/lib/stripe-server";
import { LandingPage } from "@/components/landing/landing-page";
import { BillingGateOverlay } from "@/components/billing-gate-overlay";
import { DashboardShell } from "@/components/dashboard-runtime-shell";
import { SignUpMapPanel } from "../../apps/web/app/sign-up/sign-up-map-panel";
import { SignUpModelLabPanel, SignUpPricingPanel } from "../../apps/web/app/sign-up/sign-up-offer-panels";
import { CareerMapResult } from "../../apps/web/components/career-map/career-map-result";

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: "profile_pass_1",
    handle: "jordan-pass",
    name: "Jordan Pass",
    avatarUrl: null,
    contactEmail: "jordan@example.com",
    stripeCustomerId: null,
    headline: "Operations Lead",
    bio: "Operations bio",
    careerPathId: "operations",
    skills: [],
    projects: [],
    learningPlan: [],
    achievements: [],
    badges: [],
    dailyUpdates: [],
    newsItems: [],
    xp: 0,
    level: 1,
    published: false,
    onboardingCompleted: true,
    acquisition: {
      last: {
        utmSource: "facebook",
        utmMedium: "paid_social",
        utmCampaign: "switch_90d_launch",
        utmContent: "ad_pass_1",
        landingPath: "/",
        capturedAt: "2026-12-09T12:00:00.000Z",
      },
    },
    createdAt: "2026-12-09T12:00:00.000Z",
    updatedAt: "2026-12-09T12:00:00.000Z",
    ...overrides,
  };
}

describe("90-Day Career Switch one-time pass ($99)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetStateForTests();
    process.env = {
      ...originalEnv,
      STRIPE_SECRET_KEY: "sk_test_pass_only",
      STRIPE_PRICE_CAREER_SWITCH_90D: "price_pass_90d_test",
      STRIPE_PRICE_ID: "price_monthly_test",
      STRIPE_ANNUAL_PRICE_ID: "price_annual_test",
      NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-537WWFYHRQ",
      NEXT_PUBLIC_APP_URL: "https://www.myaiskilltutor.com",
    };

    mockRuntimeClaimStripeWebhookEvent.mockReset().mockResolvedValue(true);
    mockRuntimeGetBillingSubscription.mockReset().mockResolvedValue(null);
    mockRuntimeGetOrCreateProfile.mockReset().mockResolvedValue(makeProfile());
    mockRuntimeMarkStripeWebhookEventProcessed.mockReset().mockResolvedValue(undefined);
    mockRuntimeReleaseStripeWebhookEventClaim.mockReset().mockResolvedValue(undefined);
    mockRuntimeUpsertBillingSubscription.mockReset().mockImplementation(async (sub: BillingSubscription) => ({
      ...sub,
      createdAt: "2026-12-09T12:00:00.000Z",
      updatedAt: "2026-12-09T12:00:00.000Z",
    }));
    mockRelayFirstPaidInvoiceConversion.mockReset();
    mockRelayPaidPassConversion.mockReset().mockResolvedValue({ skipped: false, relays: [] });
    mockStripeChargeRetrieve.mockReset();
    mockStripeCheckoutCreate.mockReset().mockResolvedValue({
      id: "cs_pass_test_1",
      url: "https://checkout.stripe.com/c/pay/cs_pass_test_1",
      status: "open",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });
    mockStripeCheckoutExpire.mockReset().mockResolvedValue({ id: "cs_expired", status: "expired" });
    mockStripeCheckoutList.mockReset().mockResolvedValue({ data: [] });
    mockStripeCheckoutRetrieve.mockReset();

    const stripe = getStripeServerClient();
    vi.spyOn(stripe.checkout.sessions, "create").mockImplementation(mockStripeCheckoutCreate as never);
    vi.spyOn(stripe.checkout.sessions, "retrieve").mockImplementation(mockStripeCheckoutRetrieve as never);
    vi.spyOn(stripe.checkout.sessions, "expire").mockImplementation(mockStripeCheckoutExpire as never);
    vi.spyOn(stripe.checkout.sessions, "list").mockImplementation(mockStripeCheckoutList as never);
    vi.spyOn(stripe.charges, "retrieve").mockImplementation(mockStripeChargeRetrieve as never);
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.unstubAllGlobals();
  });

  test("resolves default checkout plan to career_switch_90d and builds one-time payment Stripe params", () => {
    expect(resolveCheckoutPlan()).toBe(CAREER_SWITCH_90D_PLAN);
    expect(resolveCheckoutPlan({ billingInterval: "month" })).toBe("month");
    expect(resolveCheckoutPlan({ billingInterval: "year" })).toBe("year");
    expect(resolveCheckoutPlan({ plan: "career_switch_90d", billingInterval: "year" })).toBe(CAREER_SWITCH_90D_PLAN);

    const params = buildStripeCheckoutSessionParams({
      mode: "payment",
      plan: CAREER_SWITCH_90D_PLAN,
      priceId: "price_pass_90d_test",
      successUrl: "https://www.myaiskilltutor.com/dashboard?billing=success&session_id={CHECKOUT_SESSION_ID}",
      cancelUrl: "https://www.myaiskilltutor.com/dashboard?billing=canceled",
      customerEmail: "jordan@example.com",
      userId: "profile_pass_1",
      trialDays: 0,
      metadata: {
        utm_source: "facebook",
        utm_medium: "paid_social",
      },
    });

    expect(params).toMatchObject({
      mode: "payment",
      payment_method_types: ["card", "link"],
      customer_creation: "always",
      customer_email: "jordan@example.com",
      line_items: [{ price: "price_pass_90d_test", quantity: 1 }],
      metadata: {
        userId: "profile_pass_1",
        plan: "career_switch_90d",
        utm_source: "facebook",
        utm_medium: "paid_social",
      },
      payment_intent_data: {
        metadata: {
          userId: "profile_pass_1",
          plan: "career_switch_90d",
          utm_source: "facebook",
          utm_medium: "paid_social",
        },
      },
    });
    expect("subscription_data" in params).toBe(false);
  });

  test("createStripeCheckoutSession creates payment-mode checkout with idempotency key, reuses open session, blocks active pass/sub, and allows renewal after 90d expiry", async () => {
    const created = await createStripeCheckoutSession({
      userId: "profile_pass_1",
      returnTo: "/dashboard/proof",
      clientUserAgent: "Mozilla/5.0 TestBrowser/1.0",
      clientIpAddress: "203.0.113.5",
      fbp: "fb.1.1700000000.123",
      fbc: "fb.1.1700000000.IwAR",
    });

    expect(created.plan).toBe("career_switch_90d");
    expect(mockStripeCheckoutCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "payment",
        line_items: [{ price: "price_pass_90d_test", quantity: 1 }],
        metadata: expect.objectContaining({
          userId: "profile_pass_1",
          plan: "career_switch_90d",
          utm_source: "facebook",
          utm_campaign: "switch_90d_launch",
          client_user_agent: "Mozilla/5.0 TestBrowser/1.0",
          client_ip_address: "203.0.113.5",
          meta_fbp: "fb.1.1700000000.123",
          meta_fbc: "fb.1.1700000000.IwAR",
        }),
      }),
      expect.objectContaining({
        idempotencyKey: expect.stringMatching(/^chk_career_switch_90d_profile_pass_1_v\d+$/),
      }),
    );

    // Second tab clicking pass checkout while first session is open reuses the open session instead of double-charging.
    mockStripeCheckoutRetrieve.mockResolvedValueOnce({
      id: "cs_pass_test_1",
      url: "https://checkout.stripe.com/c/pay/cs_pass_test_1",
      status: "open",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });
    const reused = await createStripeCheckoutSession({
      userId: "profile_pass_1",
      returnTo: "/dashboard/proof",
      plan: "career_switch_90d",
    });
    expect(reused.session.id).toBe("cs_pass_test_1");
    expect(mockStripeCheckoutCreate).toHaveBeenCalledTimes(1);

    // Switching to monthly expires the open pass session before creating the new session.
    mockStripeCheckoutRetrieve.mockResolvedValueOnce({
      id: "cs_pass_test_1",
      url: "https://checkout.stripe.com/c/pay/cs_pass_test_1",
      status: "open",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });
    mockStripeCheckoutCreate.mockResolvedValueOnce({
      id: "cs_month_test_2",
      url: "https://checkout.stripe.com/c/pay/cs_month_test_2",
      status: "open",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });
    const switched = await createStripeCheckoutSession({
      userId: "profile_pass_1",
      returnTo: "/dashboard/proof",
      plan: "month",
    });
    expect(mockStripeCheckoutExpire).toHaveBeenCalledWith("cs_pass_test_1");
    expect(switched.session.id).toBe("cs_month_test_2");

    mockRuntimeGetBillingSubscription.mockResolvedValueOnce({
      userId: "profile_pass_1",
      status: "active",
      planType: "career_switch_90d",
      passExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      stripeSubscriptionId: "pass_cs_active_1",
    });

    await expect(
      createStripeCheckoutSession({
        userId: "profile_pass_1",
        returnTo: "/dashboard/proof",
      }),
    ).rejects.toThrow("BILLING_SUBSCRIPTION_ALREADY_ACTIVE");

    // Once the 90-day pass has expired, purchasing another pass or switching to monthly succeeds.
    mockRuntimeGetBillingSubscription.mockResolvedValueOnce({
      userId: "profile_pass_1",
      status: "active",
      planType: "career_switch_90d",
      passExpiresAt: "2026-01-01T00:00:00.000Z",
      stripeSubscriptionId: "pass_cs_expired_1",
    });
    mockStripeCheckoutRetrieve.mockResolvedValueOnce({
      id: "cs_month_test_2",
      status: "expired",
    });

    const renewed = await createStripeCheckoutSession({
      userId: "profile_pass_1",
      returnTo: "/dashboard/proof",
      plan: "career_switch_90d",
    });
    expect(renewed.session.id).toBe("cs_pass_test_1");
  });

  test("checkout.session.completed (payment, career_switch_90d) grants 90-day access, enforces ownership, and is webhook-idempotent", async () => {
    const paidAtUnix = 1_765_320_000;
    const expectedExpiryIso = computePassExpiryIso(paidAtUnix, CAREER_SWITCH_90D_DAYS);
    mockStripeCheckoutRetrieve.mockResolvedValue({
      id: "cs_paid_90d_1",
      mode: "payment",
      payment_status: "paid",
      amount_total: 9900,
      currency: "usd",
      customer: "cus_pass_1",
      created: paidAtUnix - 10,
      payment_intent: {
        id: "pi_pass_1",
        created: paidAtUnix,
        latest_charge: { id: "ch_pass_1", created: paidAtUnix },
      },
      line_items: {
        data: [{ price: { id: "price_pass_90d_test" } }],
      },
      metadata: {
        userId: "profile_pass_1",
        plan: "career_switch_90d",
        client_user_agent: "Mozilla/5.0 PassAgent/1.0",
        client_ip_address: "198.51.100.77",
        meta_fbp: "fb.1.1765320000.111",
        meta_fbc: "fb.1.1765320000.IwAR",
      },
    });

    const event = {
      id: "evt_pass_90d_1",
      type: "checkout.session.completed",
      created: paidAtUnix,
      data: {
        object: {
          id: "cs_paid_90d_1",
          mode: "payment",
          payment_status: "paid",
          metadata: {
            userId: "profile_pass_1",
            plan: "career_switch_90d",
          },
        },
      },
    };

    const synced = await handleStripeWebhookEvent(event as never);
    expect(synced).toMatchObject({
      userId: "profile_pass_1",
      status: "active",
      planType: "career_switch_90d",
      stripeCheckoutSessionId: "cs_paid_90d_1",
      stripePaymentIntentId: "pi_pass_1",
      passExpiresAt: expectedExpiryIso,
      currentPeriodEndsAt: expectedExpiryIso,
    });
    expect(getBillingPasses("profile_pass_1")).toHaveLength(1);
    expect(mockRuntimeUpsertBillingSubscription).not.toHaveBeenCalled();
    expect(mockRelayPaidPassConversion).toHaveBeenCalledWith(
      expect.objectContaining({
        session: expect.objectContaining({
          id: "cs_paid_90d_1",
          clientUserAgent: "Mozilla/5.0 PassAgent/1.0",
          clientIpAddress: "198.51.100.77",
          fbp: "fb.1.1765320000.111",
          fbc: "fb.1.1765320000.IwAR",
        }),
      }),
    );
    expect(mockRuntimeMarkStripeWebhookEventProcessed).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: "evt_pass_90d_1",
        userId: "profile_pass_1",
      }),
    );

    // Duplicate webhook retry skips processing cleanly.
    mockRuntimeClaimStripeWebhookEvent.mockResolvedValueOnce(false);
    const duplicate = await handleStripeWebhookEvent(event as never);
    expect(duplicate).toBeNull();
    expect(getBillingPasses("profile_pass_1")).toHaveLength(1);

    // Ownership guard blocks syncing another user's Checkout session.
    await expect(
      syncBillingFromCheckoutSession({
        userId: "attacker_profile",
        sessionId: "cs_paid_90d_1",
      }),
    ).rejects.toThrow("STRIPE_SESSION_OWNERSHIP_MISMATCH");

    // Unpaid payment session does not grant access.
    mockStripeCheckoutRetrieve.mockResolvedValueOnce({
      id: "cs_unpaid_90d_1",
      mode: "payment",
      payment_status: "unpaid",
      metadata: { userId: "profile_pass_1", plan: "career_switch_90d" },
    });
    await expect(
      syncBillingFromCheckoutSession({
        userId: "profile_pass_1",
        sessionId: "cs_unpaid_90d_1",
      }),
    ).rejects.toThrow("STRIPE_PAYMENT_NOT_PAID");
  });

  test("billing_checkout_completed carries traffic_type, utm_id and ad_id, and the purchase relay gets the QA flag", async () => {
    mockCaptureServerPosthog.mockReset().mockResolvedValue(undefined);
    mockRuntimeGetOrCreateProfile.mockReset().mockResolvedValue(
      makeProfile({ acquisition: { last: { utmSource: "facebook", utmContent: "offer-career-switch-99", utmId: "120200001", adId: "120200003" } } } as Partial<UserProfile>),
    );
    const paidAtUnix = 1_765_330_000;
    mockStripeCheckoutRetrieve.mockResolvedValue({
      id: "cs_paid_qa_1",
      mode: "payment",
      payment_status: "paid",
      amount_total: 9900,
      currency: "usd",
      customer: "cus_pass_qa",
      created: paidAtUnix - 10,
      payment_intent: { id: "pi_qa_1", created: paidAtUnix, latest_charge: { id: "ch_qa_1", created: paidAtUnix } },
      line_items: { data: [{ price: { id: "price_pass_90d_test" } }] },
      metadata: { userId: "profile_pass_1", plan: "career_switch_90d", traffic_type: "qa" },
    });
    await handleStripeWebhookEvent({
      id: "evt_pass_qa_1",
      type: "checkout.session.completed",
      created: paidAtUnix,
      data: { object: { id: "cs_paid_qa_1", mode: "payment", payment_status: "paid", metadata: { userId: "profile_pass_1", plan: "career_switch_90d" } } },
    } as never);
    expect(mockCaptureServerPosthog).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "billing_checkout_completed",
        properties: expect.objectContaining({ traffic_type: "qa", utm_id: "120200001", ad_id: "120200003" }),
      }),
    );
    expect(mockRelayPaidPassConversion).toHaveBeenCalledWith(expect.objectContaining({ session: expect.objectContaining({ trafficType: "qa" }) }));
  });

  test("treats expired 90-day passes as inactive while leaving existing recurring subscriptions untouched", () => {
    const paidAtUnix = Math.floor(Date.UTC(2026, 0, 1, 0, 0, 0) / 1000);
    const pass = buildCareerSwitchPassRecord({
      userId: "profile_pass_1",
      checkoutSessionId: "cs_expiry_check",
      stripePriceId: "price_pass_90d_test",
      paidAtUnixSeconds: paidAtUnix,
    });

    const day89 = new Date((paidAtUnix + 89 * 86_400) * 1000);
    const day90 = new Date((paidAtUnix + 90 * 86_400) * 1000);

    expect(resolveEffectiveBillingStatus(pass, day89)).toBe("active");
    expect(billingAccessAllowed(pass, day89)).toBe(true);
    expect(shouldRedirectBlockedDashboardPath("/dashboard/proof", pass, day89)).toBe(false);

    expect(resolveEffectiveBillingStatus(pass, day90)).toBe("expired");
    expect(billingAccessAllowed(pass, day90)).toBe(false);
    expect(shouldRedirectBlockedDashboardPath("/dashboard/proof", pass, day90)).toBe(true);
    expect(shouldRedirectBlockedDashboardPath("/dashboard/proof", "expired")).toBe(true);

    // Existing subscriptions often have currentPeriodEndsAt: null and must stay active.
    const legacyActiveSub: Pick<
      BillingSubscription,
      "status" | "planType" | "stripeSubscriptionId" | "passExpiresAt" | "currentPeriodEndsAt"
    > = {
      status: "active",
      planType: "subscription",
      stripeSubscriptionId: "sub_legacy_existing",
      passExpiresAt: null,
      currentPeriodEndsAt: null,
    };
    expect(resolveEffectiveBillingStatus(legacyActiveSub, day90)).toBe("active");
    expect(billingAccessAllowed(legacyActiveSub, day90)).toBe(true);
  });

  test("client tracking sends InitiateCheckout ($99) on pass start and Purchase ($99) with GA4 plan=career_switch_90d only on verified pass success", () => {
    const fbq = vi.fn();
    const gtag = vi.fn();
    const sendBeacon = vi.fn(() => true);

    vi.stubGlobal("window", {
      fbq,
      gtag,
      location: { href: "https://www.myaiskilltutor.com/dashboard?billing=success&session_id=cs_pass_track_1", pathname: "/dashboard" },
    });
    vi.stubGlobal("document", { cookie: "", referrer: "" });
    vi.stubGlobal("navigator", { sendBeacon });

    trackAdCheckoutStarted({
      sessionId: "cs_pass_track_1",
      source: "billing_gate",
      plan: "career_switch_90d",
    });

    expect(fbq).toHaveBeenCalledWith(
      "track",
      "InitiateCheckout",
      expect.objectContaining({
        value: 99,
        currency: "USD",
        content_type: "product",
        content_ids: ["career_switch_90d"],
      }),
      { eventID: "checkout_started_cs_pass_track_1" },
    );
    expect(gtag).toHaveBeenCalledWith(
      "event",
      "begin_checkout",
      expect.objectContaining({
        value: 99,
        currency: "USD",
        transaction_id: "cs_pass_track_1",
        plan: "career_switch_90d",
      }),
    );

    fbq.mockClear();
    gtag.mockClear();
    sendBeacon.mockClear();

    trackAdCheckoutCompleted({
      sessionId: "cs_pass_track_1",
      source: "dashboard_billing_success",
      planId: "career_switch_90d",
      value: 99,
    });

    expect(fbq).toHaveBeenCalledTimes(1);
    expect(fbq).toHaveBeenCalledWith(
      "track",
      "Purchase",
      expect.objectContaining({
        value: 99,
        currency: "USD",
        content_type: "product",
        content_ids: ["career_switch_90d"],
        order_id: "cs_pass_track_1",
      }),
      { eventID: "pass_purchase_cs_pass_track_1" },
    );
    expect(gtag).toHaveBeenCalledWith(
      "event",
      "purchase",
      expect.objectContaining({
        transaction_id: "cs_pass_track_1",
        value: 99,
        currency: "USD",
        plan: "career_switch_90d",
      }),
    );
    // Do not send StartTrial relay via browser conversion endpoint for one-time pass.
    expect(sendBeacon).not.toHaveBeenCalled();
  });

  test("public pricing surfaces remove dev placeholders and personal names", () => {
    const pricingFiles = [
      "apps/web/app/sign-up/[[...sign-up]]/page.tsx",
      "apps/web/app/sign-up/sign-up-map-panel.tsx",
      "apps/web/app/sign-up/sign-up-offer-panels.tsx",
      "apps/web/components/billing-gate-overlay.tsx",
      "apps/web/components/career-map/career-map-actions.tsx",
      "apps/web/components/career-map/career-map-result.tsx",
      "apps/web/app/map/page.tsx",
      "apps/web/app/lp/[slug]/page.tsx",
      "apps/web/app/train-your-own-model/page.tsx",
      "apps/web/lib/ad-landings.ts",
      "apps/web/components/legal/terms-content.ts",
      "apps/web/components/legal/privacy-content.ts",
      "apps/web/lib/stripe-server.ts",
    ];

    for (const rel of pricingFiles) {
      const src = readFileSync(path.resolve(process.cwd(), rel), "utf8");
      expect(src, `${rel} dev placeholder /u/[handle]`).not.toContain("/u/[handle]");
      expect(src, `${rel} dev placeholder /verify/[id]`).not.toContain("/verify/[id]");
      expect(src, `${rel} personal name`).not.toMatch(/Miguel\s+Sanchez/i);
    }

    const strictlyCleanOfferRenders = [
      renderToStaticMarkup(createElement(BillingGateOverlay, {})),
      renderToStaticMarkup(createElement(SignUpMapPanel)),
      renderToStaticMarkup(createElement(SignUpPricingPanel)),
      renderToStaticMarkup(createElement(SignUpModelLabPanel)),
      renderToStaticMarkup(
        createElement(CareerMapResult, {
          mapId: "map-1",
          token: "tok_abcdefghijklmnop",
          map: EXAMPLE_CAREER_MAP,
          source: "paste",
          hasEmail: false,
          signedIn: false,
          viewer: "owner",
          shareUrl: "https://www.myaiskilltutor.com/map/tok_abcdefghijklmnop",
        }),
      ),
    ];
    for (const html of strictlyCleanOfferRenders) {
      expect(html).not.toContain("/u/[handle]");
      expect(html).not.toContain("/verify/[id]");
      expect(html).not.toContain("Model Lab");
      expect(html).not.toContain("voice model");
      expect(html).not.toMatch(/Miguel\s+Sanchez/i);
    }

    const landingHtml = renderToStaticMarkup(
      createElement(LandingPage, { signedIn: false, remappedRoutes: [], guides: [] }),
    );
    const pricingSection = landingHtml.slice(
      landingHtml.indexOf('data-testid="landing-pricing"'),
      landingHtml.indexOf('data-testid="landing-faq"'),
    );
    expect(pricingSection).not.toContain("/u/[handle]");
    expect(pricingSection).not.toContain("/verify/[id]");
    expect(pricingSection).not.toMatch(/Miguel\s+Sanchez/i);
    // Owner-approved site copy (2026-12-10): the landing page names both model
    // tools, each for what it is. The voice model is the one visitors can try;
    // Model Lab is a LoRA fine-tune that stays in the account.
    expect(pricingSection).toContain("A voice model visitors can try, and Model Lab to train a small model on your own writing");
    expect(landingHtml).toContain("a real LoRA fine-tune");
    expect(landingHtml).toContain("it stays in your account");
    expect(landingHtml).not.toMatch(/try (my|their|her|his) Model Lab|Model Lab[^.]*visitors can/i);
    expect(landingHtml).toContain("voice model works in context");

    // P2: no paid offer surface sells public /vignettes ("8 workplace AI scenarios") as a paid benefit.
    const paidCopyFiles = [
      "apps/web/components/landing/landing-content.ts",
      "apps/web/components/billing-gate-overlay.tsx",
      "apps/web/app/lp/[slug]/page.tsx",
      "apps/web/app/sign-up/sign-up-map-panel.tsx",
      "apps/web/app/sign-up/sign-up-offer-panels.tsx",
      "apps/web/app/train-your-own-model/page.tsx",
      "apps/web/components/career-map/career-map-actions.tsx",
      "apps/web/components/career-map/career-map-result.tsx",
      "apps/web/components/legal/terms-content.ts",
      "apps/web/public/.well-known/agent-card.json",
      "apps/web/public/llms.txt",
      "packages/shared/src/billing-checkout-reminders.ts",
    ];
    for (const rel of paidCopyFiles) {
      const src = readFileSync(path.resolve(process.cwd(), rel), "utf8");
      expect(src, rel).not.toMatch(/8\s+(hands-on\s+|scored\s+)?workplace AI scenarios/i);
    }
  });

  test("charge.refunded and charge.dispute.created revoke pass access while partial refunds leave access intact", async () => {
    const paidAtUnix = Math.floor(Date.now() / 1000) - 3600;
    mockStripeCheckoutRetrieve.mockResolvedValueOnce({
      id: "cs_refund_test_1",
      mode: "payment",
      payment_status: "paid",
      amount_total: 9900,
      currency: "usd",
      customer: "cus_refund_1",
      created: paidAtUnix,
      payment_intent: {
        id: "pi_refund_1",
        created: paidAtUnix,
        latest_charge: { id: "ch_refund_1", created: paidAtUnix },
      },
      line_items: { data: [{ price: { id: "price_pass_90d_test" } }] },
      metadata: { userId: "profile_pass_1", plan: "career_switch_90d" },
    });

    await syncBillingFromCheckoutSession({
      userId: "profile_pass_1",
      sessionId: "cs_refund_test_1",
    });

    expect(
      resolveEffectiveBillingEntitlement({
        passes: getBillingPasses("profile_pass_1"),
        subscription: null,
      }).accessAllowed,
    ).toBe(true);

    // Partial refund does NOT revoke pass access.
    const partial = await handleStripeWebhookEvent({
      id: "evt_partial_refund_1",
      type: "charge.refunded",
      data: {
        object: {
          id: "ch_refund_1",
          payment_intent: "pi_refund_1",
          amount: 9900,
          amount_refunded: 2000,
          refunded: false,
        },
      },
    } as never);
    expect(partial).toBeNull();
    expect(
      resolveEffectiveBillingEntitlement({
        passes: getBillingPasses("profile_pass_1"),
        subscription: null,
      }).accessAllowed,
    ).toBe(true);

    // Full refund revokes pass access immediately.
    const fullRefund = await handleStripeWebhookEvent({
      id: "evt_full_refund_1",
      type: "charge.refunded",
      data: {
        object: {
          id: "ch_refund_1",
          payment_intent: "pi_refund_1",
          amount: 9900,
          amount_refunded: 9900,
          refunded: true,
        },
      },
    } as never);
    expect(fullRefund?.status).toBe("canceled");
    const afterRefund = resolveEffectiveBillingEntitlement({
      passes: getBillingPasses("profile_pass_1"),
      subscription: null,
    });
    expect(afterRefund.accessAllowed).toBe(false);
    expect(afterRefund.status).toBe("canceled");

    // Dispute created (with charge fallback when dispute.payment_intent is omitted) revokes pass access.
    mockStripeCheckoutRetrieve.mockResolvedValueOnce({
      id: "cs_dispute_test_1",
      mode: "payment",
      payment_status: "paid",
      amount_total: 9900,
      currency: "usd",
      customer: "cus_dispute_1",
      created: paidAtUnix,
      payment_intent: {
        id: "pi_dispute_1",
        created: paidAtUnix,
        latest_charge: { id: "ch_dispute_1", created: paidAtUnix },
      },
      line_items: { data: [{ price: { id: "price_pass_90d_test" } }] },
      metadata: { userId: "profile_pass_1", plan: "career_switch_90d" },
    });
    await syncBillingFromCheckoutSession({
      userId: "profile_pass_1",
      sessionId: "cs_dispute_test_1",
    });
    mockStripeChargeRetrieve.mockResolvedValueOnce({
      id: "ch_dispute_1",
      payment_intent: "pi_dispute_1",
    });

    const disputed = await handleStripeWebhookEvent({
      id: "evt_dispute_1",
      type: "charge.dispute.created",
      data: {
        object: {
          id: "dp_1",
          charge: "ch_dispute_1",
          payment_intent: null,
        },
      },
    } as never);
    expect(disputed?.status).toBe("canceled");
    expect(
      resolveEffectiveBillingEntitlement({
        passes: getBillingPasses("profile_pass_1"),
        subscription: null,
      }).accessAllowed,
    ).toBe(false);
  });

  test("pass and subscription stay isolated: subscription webhooks never overwrite an active pass and entitlement checks both", async () => {
    // Existing user_test_0001 has a past_due subscription in billing_subscriptions.
    upsertBillingSubscription({
      userId: "user_test_0001",
      stripeCustomerId: "cus_sub_1",
      stripeSubscriptionId: "sub_old_1",
      stripePriceId: "price_monthly_test",
      status: "past_due",
      trialEndsAt: null,
      currentPeriodEndsAt: "2026-12-01T00:00:00.000Z",
      cancelAtPeriodEnd: false,
    });

    const paidAtUnix = Math.floor(Date.now() / 1000);
    mockStripeCheckoutRetrieve.mockResolvedValueOnce({
      id: "cs_coexist_pass_1",
      mode: "payment",
      payment_status: "paid",
      amount_total: 9900,
      currency: "usd",
      customer: "cus_sub_1",
      created: paidAtUnix,
      payment_intent: {
        id: "pi_coexist_1",
        created: paidAtUnix,
        latest_charge: { id: "ch_coexist_1", created: paidAtUnix },
      },
      line_items: { data: [{ price: { id: "price_pass_90d_test" } }] },
      metadata: { userId: "user_test_0001", plan: "career_switch_90d" },
    });

    await syncBillingFromCheckoutSession({
      userId: "user_test_0001",
      sessionId: "cs_coexist_pass_1",
    });

    // Subscription row is still preserved in billing_subscriptions AND pass is stored in billing_passes.
    expect(getBillingSubscription("user_test_0001")?.stripeSubscriptionId).toBe("sub_old_1");
    expect(getBillingPasses("user_test_0001")).toHaveLength(1);

    // Late subscription canceled webhook updates subscription row without clobbering the active pass.
    await handleStripeWebhookEvent({
      id: "evt_sub_canceled_after_pass",
      type: "customer.subscription.deleted",
      data: {
        object: {
          id: "sub_old_1",
          customer: "cus_sub_1",
          status: "canceled",
          cancel_at_period_end: false,
          trial_end: null,
          current_period_end: paidAtUnix,
          items: { data: [{ price: { id: "price_monthly_test" } }] },
          metadata: { userId: "user_test_0001" },
        },
      },
    } as never);

    const entitlementWithActivePass = resolveEffectiveBillingEntitlement({
      passes: getBillingPasses("user_test_0001"),
      subscription: {
        ...getBillingSubscription("user_test_0001")!,
        status: "canceled",
      },
    });
    expect(entitlementWithActivePass.accessAllowed).toBe(true);
    expect(entitlementWithActivePass.status).toBe("active");
    expect(entitlementWithActivePass.subscription?.planType).toBe("career_switch_90d");

    // Any active pass OR active/trialing subscription grants access.
    const expiredPass: BillingPass = {
      id: "pass_exp",
      userId: "user_test_0001",
      planType: "career_switch_90d",
      stripeCheckoutSessionId: "cs_exp",
      stripePaymentIntentId: "pi_exp",
      stripeCustomerId: "cus_sub_1",
      stripePriceId: "price_pass_90d_test",
      status: "active",
      purchasedAt: "2025-01-01T00:00:00.000Z",
      passExpiresAt: "2025-04-01T00:00:00.000Z",
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-01-01T00:00:00.000Z",
    };
    const trialingSub: BillingSubscription = {
      userId: "user_test_0001",
      stripeCustomerId: "cus_sub_1",
      stripeSubscriptionId: "sub_new_trial",
      stripePriceId: "price_monthly_test",
      status: "trialing",
      planType: "subscription",
      trialEndsAt: "2027-01-01T00:00:00.000Z",
      currentPeriodEndsAt: "2027-01-01T00:00:00.000Z",
      cancelAtPeriodEnd: false,
      createdAt: "2026-12-09T00:00:00.000Z",
      updatedAt: "2026-12-09T00:00:00.000Z",
    };
    const entitlementWithSub = resolveEffectiveBillingEntitlement({
      passes: [expiredPass],
      subscription: trialingSub,
    });
    expect(entitlementWithSub.accessAllowed).toBe(true);
    expect(entitlementWithSub.status).toBe("trialing");
  });

  test("existing annual subscribers keep access: an annual renewal webhook still syncs and grants access", async () => {
    const renewedAtUnix = Math.floor(Date.now() / 1000);
    const nextYearUnix = renewedAtUnix + 365 * 24 * 60 * 60;
    const synced = await handleStripeWebhookEvent({
      id: "evt_annual_renewal_1",
      type: "customer.subscription.updated",
      data: {
        object: {
          id: "sub_annual_1",
          customer: "cus_annual_1",
          status: "active",
          cancel_at_period_end: false,
          trial_end: null,
          current_period_end: nextYearUnix,
          items: { data: [{ price: { id: "price_annual_test" } }] },
          metadata: { userId: "profile_annual_1" },
        },
      },
    } as never);

    expect(mockRuntimeUpsertBillingSubscription).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "profile_annual_1",
        stripeSubscriptionId: "sub_annual_1",
        stripePriceId: "price_annual_test",
        status: "active",
      }),
    );
    expect(synced).toMatchObject({ stripePriceId: "price_annual_test", status: "active" });

    const entitlement = resolveEffectiveBillingEntitlement({
      passes: [],
      subscription: synced as BillingSubscription,
    });
    expect(entitlement.accessAllowed).toBe(true);
    expect(entitlement.status).toBe("active");
  });

  test("createStripeCheckoutSession refuses a new annual checkout and never calls Stripe", async () => {
    await expect(
      createStripeCheckoutSession({ userId: "profile_pass_1", returnTo: "/dashboard", plan: "year" }),
    ).rejects.toThrow("BILLING_PLAN_NOT_OFFERED");
    await expect(
      createStripeCheckoutSession({ userId: "profile_pass_1", returnTo: "/dashboard", billingInterval: "year" }),
    ).rejects.toThrow("BILLING_PLAN_NOT_OFFERED");
    expect(mockStripeCheckoutCreate).not.toHaveBeenCalled();
  });

  test("DashboardShell displays the 90-day pass expiry date when a pass is active", () => {
    const expiresIso = "2027-03-09T12:00:00.000Z";
    const expectedLabel = formatPassExpiryDate(expiresIso);
    expect(expectedLabel).toBe("Mar 9, 2027");

    const html = renderToStaticMarkup(
      createElement(
        DashboardShell,
        {
          activeTab: "home",
          headerTitle: "Welcome",
          runtimeBootstrap: {
            auth: { userId: "user_1", name: "Jordan", email: "j@example.com", avatarUrl: null },
            summary: null,
            billing: {
              planType: "career_switch_90d",
              status: "active",
              passExpiresAt: expiresIso,
            },
          },
        },
        "Dashboard body",
      ),
    );
    expect(html).toContain('data-pass-expiry="1"');
    expect(html).toContain('data-header-pass-expiry="1"');
    expect(html).toContain("Access until Mar 9, 2027");
  });
});
