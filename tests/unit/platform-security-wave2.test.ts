import { readFileSync } from "node:fs";
import path from "node:path";
import React, { createElement } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { EXAMPLE_CAREER_MAP, type CareerMap, type UserProfile } from "@aitutor/shared";

(globalThis as { React?: typeof React }).React = React;

const {
  mockGetAuthSeed,
  mockGetUserId,
  mockRuntimeFindUserByHandle,
  mockRuntimeFindUserById,
  mockRuntimeGetOrCreateProfile,
  mockRuntimeGetBillingSubscription,
  mockRuntimeUpsertBillingSubscription,
  mockRuntimeFindOnboardingSession,
  mockSendAssessmentReportEmail,
  mockGenerateAssessmentReport,
  mockStripeCheckoutCreate,
  mockStripeCheckoutRetrieve,
} = vi.hoisted(() => ({
  mockGetAuthSeed: vi.fn(),
  mockGetUserId: vi.fn(),
  mockRuntimeFindUserByHandle: vi.fn(),
  mockRuntimeFindUserById: vi.fn(),
  mockRuntimeGetOrCreateProfile: vi.fn(),
  mockRuntimeGetBillingSubscription: vi.fn(),
  mockRuntimeUpsertBillingSubscription: vi.fn(),
  mockRuntimeFindOnboardingSession: vi.fn(),
  mockSendAssessmentReportEmail: vi.fn(),
  mockGenerateAssessmentReport: vi.fn(),
  mockStripeCheckoutCreate: vi.fn(),
  mockStripeCheckoutRetrieve: vi.fn(),
}));

class MockNextRequest extends Request {
  nextUrl: URL;

  constructor(input: string, init?: RequestInit) {
    super(input, init);
    this.nextUrl = new URL(input);
  }
}

vi.mock("next/server", () => ({
  NextRequest: MockNextRequest,
  NextResponse: {
    json: (body: unknown, init?: ResponseInit) =>
      new Response(JSON.stringify(body), {
        status: init?.status ?? 200,
        headers: {
          "content-type": "application/json",
          ...(init?.headers ?? {}),
        },
      }),
  },
}), { virtual: true });

vi.mock("../../apps/web/node_modules/next/navigation.js", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

vi.mock("@/lib/auth", () => ({
  getAuthSeed: mockGetAuthSeed,
}));

vi.mock("@/lib/api", () => ({
  getUserId: mockGetUserId,
}));

vi.mock("@/lib/analytics", () => ({
  captureAnalyticsEvent: vi.fn(),
  getOrCreateFunnelVisitorId: vi.fn(() => "visitor_wave2"),
}));

vi.mock("@/lib/funnel-events-server", () => ({
  recordPersistedFunnelEvent: vi.fn(async () => {}),
}));

vi.mock("@/lib/posthog-server", () => ({
  captureServerPosthogEvent: vi.fn(async () => {}),
}));

vi.mock("@/lib/assessment-report-email", () => ({
  sendAssessmentReportEmail: mockSendAssessmentReportEmail,
}));

vi.mock("@/lib/assessment-report", () => ({
  computeDeterministicAssessmentScore: vi.fn(() => 64),
  generateAssessmentReport: mockGenerateAssessmentReport,
}));

vi.mock("@/lib/runtime", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../apps/web/lib/runtime")>();
  return {
    ...actual,
    runtimeFindUserByHandle: mockRuntimeFindUserByHandle,
    runtimeFindUserById: mockRuntimeFindUserById,
    runtimeGetOrCreateProfile: mockRuntimeGetOrCreateProfile,
    runtimeGetBillingSubscription: mockRuntimeGetBillingSubscription,
    runtimeUpsertBillingSubscription: mockRuntimeUpsertBillingSubscription,
    runtimeFindOnboardingSession: mockRuntimeFindOnboardingSession,
  };
});

vi.mock("stripe", () => {
  return {
    default: class MockStripe {
      checkout = {
        sessions: {
          create: mockStripeCheckoutCreate,
          retrieve: mockStripeCheckoutRetrieve,
        },
      };
      subscriptions = {
        retrieve: vi.fn(),
      };
    },
  };
});

import nextConfig from "../../apps/web/next.config";
import { POST as realtimePost } from "../../apps/web/app/chat-onboarding-prototype/realtime/route";
import { GET as profileByHandleGet } from "../../apps/web/app/api/profile/[handle]/route";
import { POST as anonStartPost } from "../../apps/web/app/api/assessment/anonymous/start/route";
import { POST as anonEmailPost } from "../../apps/web/app/api/assessment/anonymous/email/route";
import { POST as anonSubmitPost } from "../../apps/web/app/api/assessment/anonymous/submit/route";
import { POST as onboardingCompletePost } from "../../apps/web/app/api/onboarding/complete/route";
import {
  consumeDurableRateLimit,
  resetAnonymousRateLimitsForTests,
} from "../../apps/web/app/api/assessment/anonymous/_rate-limit";
import { POST as billingCheckoutPost } from "../../apps/web/app/api/billing/checkout/route";
import {
  createStripeCheckoutSession,
  getStripeServerClient,
  syncBillingFromCheckoutSession,
} from "../../apps/web/lib/stripe-server";
import {
  appendAssessmentReport,
  createAnonymousAssessment,
  resetAnonymousAssessmentStateForTests,
} from "../../apps/web/lib/anonymous-assessment";
import { RemapSiteHeader } from "../../apps/web/components/remap/site-chrome";
import {
  CareerMapResult,
  formatCareerMapFieldLabel,
} from "../../apps/web/components/career-map/career-map-result";

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: "profile_owner_1",
    handle: "jordan-ellis",
    name: "Jordan Ellis",
    avatarUrl: "https://example.com/avatar.png",
    contactEmail: "private-jordan@example.com",
    stripeCustomerId: "cus_secret_12345",
    headline: "AI Workflow Operations Lead",
    bio: "Public bio text",
    careerPathId: "operations",
    skills: [{ skill: "Workflow Automation", status: "verified", score: 88, evidenceCount: 2 }],
    tools: ["SQL", "Python"],
    socialLinks: { linkedin: "https://linkedin.com/in/jordan-ellis" },
    published: true,
    tokensUsed: 9420,
    goals: ["upskill_current_job"],
    acquisition: {
      first: { utmSource: "google", utmMedium: "cpc", utmCampaign: "career_map" },
    },
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-08T00:00:00.000Z",
    ...overrides,
  };
}

const VALID_SUBMIT_BODY = {
  careerPathId: "operations",
  careerCategoryLabel: "Operations Manager",
  situation: "employed" as const,
  goals: ["upskill_current_job"],
  aiComfort: 3,
  answers: [
    { questionId: "ai_tool_frequency", value: 4 },
    { questionId: "prompt_skill", value: 3 },
  ],
};

describe("Wave 2 platform security & Ember UX fixes", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    resetAnonymousRateLimitsForTests();
    resetAnonymousAssessmentStateForTests();
    process.env.PERSISTENCE_MODE = "memory";
    delete process.env.SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SUPABASE_SERVICE_KEY;
    process.env.STRIPE_SECRET_KEY = "sk_test_wave2";
    process.env.STRIPE_PRICE_ID = "price_month_wave2";
    process.env.STRIPE_ANNUAL_PRICE_ID = "price_year_wave2";
    delete process.env.ENABLE_CHAT_ONBOARDING_PROTOTYPE;
    const stripe = getStripeServerClient();
    vi.spyOn(stripe.checkout.sessions, "create").mockImplementation(mockStripeCheckoutCreate as never);
    vi.spyOn(stripe.checkout.sessions, "retrieve").mockImplementation(mockStripeCheckoutRetrieve as never);
    mockGetAuthSeed.mockResolvedValue(null);
    mockGetUserId.mockReturnValue(null);
    mockSendAssessmentReportEmail.mockResolvedValue(true);
    mockGenerateAssessmentReport.mockResolvedValue({
      model: "gpt-test",
      report: {
        readinessScore: 72,
        headline: "Strong operations foundation",
        strengths: [],
        gaps: [],
        plan: [],
      },
    });
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe("P0-2: OpenAI Realtime secret minter shut down", () => {
    test("proxy.ts no longer lists /chat-onboarding-prototype as a public route", () => {
      const proxySource = readFileSync(path.resolve(process.cwd(), "apps/web/proxy.ts"), "utf8");
      expect(proxySource).not.toContain("/chat-onboarding-prototype");
    });

    test("POST /chat-onboarding-prototype/realtime rejects unauthenticated callers with 401", async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch");
      const req = new MockNextRequest("https://myaiskilltutor.com/chat-onboarding-prototype/realtime", {
        method: "POST",
      });
      const res = await realtimePost(req as never);
      const body = await res.json();

      expect(res.status).toBe(401);
      expect(body.ok).toBe(false);
      expect(body.error.code).toBe("UNAUTHENTICATED");
      expect(fetchSpy).not.toHaveBeenCalled();
      fetchSpy.mockRestore();
    });

    test("POST /chat-onboarding-prototype/realtime returns 403 when disabled even for signed-in users", async () => {
      mockGetAuthSeed.mockResolvedValue({ userId: "user_signed_in", name: "Signed In" });
      const fetchSpy = vi.spyOn(globalThis, "fetch");
      const req = new MockNextRequest("https://myaiskilltutor.com/chat-onboarding-prototype/realtime", {
        method: "POST",
      });
      const res = await realtimePost(req as never);
      const body = await res.json();

      expect(res.status).toBe(403);
      expect(body.ok).toBe(false);
      expect(body.error.code).toBe("PROTOTYPE_DISABLED");
      expect(fetchSpy).not.toHaveBeenCalled();
      fetchSpy.mockRestore();
    });
  });

  describe("P0-3: GET /api/profile/[handle] strips private PII for non-owners", () => {
    test("non-owner signed-in user receives only public fields — never contactEmail or stripeCustomerId", async () => {
      const targetProfile = makeProfile();
      mockRuntimeFindUserByHandle.mockResolvedValue(targetProfile);
      mockGetAuthSeed.mockResolvedValue({ userId: "user_other_999" });
      mockRuntimeFindUserById.mockResolvedValue(makeProfile({ id: "profile_other_999", handle: "other-user" }));

      const req = new MockNextRequest("https://myaiskilltutor.com/api/profile/jordan-ellis");
      const res = await profileByHandleGet(req as never, {
        params: Promise.resolve({ handle: "jordan-ellis" }),
      });
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.ok).toBe(true);
      expect(body.profile.handle).toBe("jordan-ellis");
      expect(body.profile.name).toBe("Jordan Ellis");
      // headline can hold the person's old job title: never handed to other visitors.
      expect(body.profile.headline).toBeUndefined();
      expect(body.profile.published).toBe(true);

      // Strictly stripped PII / billing / internal columns
      expect(body.profile.contactEmail).toBeUndefined();
      expect(body.profile.stripeCustomerId).toBeUndefined();
      expect(body.profile.acquisition).toBeUndefined();
      expect(body.profile.tokensUsed).toBeUndefined();
      expect(body.profile.goals).toBeUndefined();
      expect(body.profile.id).toBeUndefined();
    });

    test("authenticated owner receives their own profile including private fields", async () => {
      const ownerProfile = makeProfile({ published: false });
      mockRuntimeFindUserByHandle.mockResolvedValue(ownerProfile);
      mockGetAuthSeed.mockResolvedValue({ userId: "clerk_owner_1" });
      mockRuntimeFindUserById.mockResolvedValue(ownerProfile);

      const req = new MockNextRequest("https://myaiskilltutor.com/api/profile/jordan-ellis");
      const res = await profileByHandleGet(req as never, {
        params: Promise.resolve({ handle: "jordan-ellis" }),
      });
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.ok).toBe(true);
      expect(body.profile.contactEmail).toBe("private-jordan@example.com");
      expect(body.profile.id).toBe("profile_owner_1");
    });
  });

  describe("P0-4: Rate limiting on anonymous assessment & onboarding endpoints", () => {
    test("POST /api/assessment/anonymous/email returns 429 after 5 requests per IP and sends at most 1 email per session", async () => {
      const created = await createAnonymousAssessment({
        careerPathId: "operations",
        visitorId: "vis_1",
      });
      await appendAssessmentReport({
        anonymousAssessmentId: created.id,
        learnerProfileId: null,
        readinessScore: 72,
        deterministicScore: 64,
        model: "gpt-test",
        report: {
          readinessScore: 72,
          headline: "Ready",
          strengths: [],
          gaps: [],
          plan: [],
        },
      });

      // Same session: 1st call sends email, 2nd call skips duplicate outbound send.
      for (let i = 0; i < 2; i++) {
        const res = await anonEmailPost(
          new MockNextRequest("https://myaiskilltutor.com/api/assessment/anonymous/email", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-forwarded-for": "203.0.113.10",
            },
            body: JSON.stringify({
              sessionToken: created.sessionToken,
              email: "learner@example.com",
            }),
          }) as never,
        );
        expect(res.status).toBe(200);
      }
      expect(mockSendAssessmentReportEmail).toHaveBeenCalledTimes(1);

      // 3 more calls from same IP on fresh sessions reach 5/10min limit; 6th returns 429.
      for (let i = 0; i < 4; i++) {
        const fresh = await createAnonymousAssessment({ careerPathId: "operations" });
        const res = await anonEmailPost(
          new MockNextRequest("https://myaiskilltutor.com/api/assessment/anonymous/email", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-forwarded-for": "203.0.113.10",
            },
            body: JSON.stringify({
              sessionToken: fresh.sessionToken,
              email: `other${i}@example.com`,
            }),
          }) as never,
        );
        if (i < 3) {
          expect(res.status).toBe(200);
        } else {
          expect(res.status).toBe(429);
          expect(res.headers.get("Retry-After")).toBeTruthy();
          const body = await res.json();
          expect(body.error.code).toBe("RATE_LIMITED");
        }
      }
    });

    test("POST /api/assessment/anonymous/submit reuses stored report on replay and returns 429 above 5/10min IP cap", async () => {
      const first = await createAnonymousAssessment({ careerPathId: "operations" });

      // First submit runs LLM once; replay on same session reuses report without calling LLM again.
      const r1 = await anonSubmitPost(
        new MockNextRequest("https://myaiskilltutor.com/api/assessment/anonymous/submit", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.20" },
          body: JSON.stringify({ ...VALID_SUBMIT_BODY, sessionToken: first.sessionToken }),
        }) as never,
      );
      expect(r1.status).toBe(200);

      const r2 = await anonSubmitPost(
        new MockNextRequest("https://myaiskilltutor.com/api/assessment/anonymous/submit", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.20" },
          body: JSON.stringify({ ...VALID_SUBMIT_BODY, sessionToken: first.sessionToken }),
        }) as never,
      );
      expect(r2.status).toBe(200);
      expect(mockGenerateAssessmentReport).toHaveBeenCalledTimes(1);

      // 3 more submits from same IP hit 5 total; 6th returns 429.
      for (let i = 0; i < 4; i++) {
        const nextSession = await createAnonymousAssessment({ careerPathId: "operations" });
        const res = await anonSubmitPost(
          new MockNextRequest("https://myaiskilltutor.com/api/assessment/anonymous/submit", {
            method: "POST",
            headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.20" },
            body: JSON.stringify({ ...VALID_SUBMIT_BODY, sessionToken: nextSession.sessionToken }),
          }) as never,
        );
        if (i < 3) {
          expect(res.status).toBe(200);
        } else {
          expect(res.status).toBe(429);
          expect(res.headers.get("Retry-After")).toBeTruthy();
        }
      }
    });

    test("POST /api/onboarding/complete returns 429 after exceeding per-IP rate limit", async () => {
      mockRuntimeFindOnboardingSession.mockResolvedValue(null);
      const makeReq = (i: number) =>
        new MockNextRequest("https://myaiskilltutor.com/api/onboarding/complete", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.30" },
          body: JSON.stringify({
            sessionId: `onb_session_${i}`,
            sessionToken: "t".repeat(28),
            careerPathId: "operations",
            situation: "employed",
            goals: ["upskill_current_job"],
            answers: [{ questionId: "q1", value: 3 }],
          }),
        });

      for (let i = 0; i < 5; i++) {
        const res = await onboardingCompletePost(makeReq(i) as never);
        expect(res.status).toBe(404);
      }

      const sixth = await onboardingCompletePost(makeReq(6) as never);
      expect(sixth.status).toBe(429);
      const body = await sixth.json();
      expect(body.error.code).toBe("RATE_LIMITED");
    });

    test("POST /api/assessment/anonymous/start returns 429 after 5 sessions per IP burst", async () => {
      const makeStartReq = () =>
        new MockNextRequest("https://myaiskilltutor.com/api/assessment/anonymous/start", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.40" },
          body: JSON.stringify({ careerPathId: "operations" }),
        });

      for (let i = 0; i < 5; i++) {
        const res = await anonStartPost(makeStartReq() as never);
        expect(res.status).toBe(200);
      }

      const sixth = await anonStartPost(makeStartReq() as never);
      expect(sixth.status).toBe(429);
      expect(sixth.headers.get("Retry-After")).toBeTruthy();
      const body = await sixth.json();
      expect(body.error.code).toBe("RATE_LIMITED");
    });

    test("consumeDurableRateLimit enforces per-IP daily cap and global daily ceiling across distinct IPs", async () => {
      const t0 = Date.parse("2026-12-09T12:00:00.000Z");
      // 2 calls in window 1, 2 calls 20 minutes later -> hits per-IP daily cap of 3
      expect(
        (await consumeDurableRateLimit({ scope: "test-daily", ip: "198.51.100.1", maxPerIpBurst: 5, maxPerIpDay: 3, maxGlobalDay: 10, nowMs: t0 })).ok,
      ).toBe(true);
      expect(
        (await consumeDurableRateLimit({ scope: "test-daily", ip: "198.51.100.1", maxPerIpBurst: 5, maxPerIpDay: 3, maxGlobalDay: 10, nowMs: t0 + 1000 })).ok,
      ).toBe(true);
      expect(
        (await consumeDurableRateLimit({ scope: "test-daily", ip: "198.51.100.1", maxPerIpBurst: 5, maxPerIpDay: 3, maxGlobalDay: 10, nowMs: t0 + 20 * 60 * 1000 })).ok,
      ).toBe(true);

      const fourthIpDay = await consumeDurableRateLimit({
        scope: "test-daily",
        ip: "198.51.100.1",
        maxPerIpBurst: 5,
        maxPerIpDay: 3,
        maxGlobalDay: 10,
        nowMs: t0 + 40 * 60 * 1000,
      });
      expect(fourthIpDay.ok).toBe(false);
      if (!fourthIpDay.ok) {
        expect(fourthIpDay.scope).toBe("ip_day");
      }

      // Global daily ceiling blocks a fresh IP once global ceiling (4) is reached
      const globalScope = "test-global-cap";
      for (let i = 0; i < 4; i++) {
        const okRes = await consumeDurableRateLimit({
          scope: globalScope,
          ip: `198.51.100.${10 + i}`,
          maxPerIpBurst: 5,
          maxPerIpDay: 5,
          maxGlobalDay: 4,
          nowMs: t0 + i * 1000,
        });
        expect(okRes.ok).toBe(true);
      }

      const globalBlocked = await consumeDurableRateLimit({
        scope: globalScope,
        ip: "198.51.100.99",
        maxPerIpBurst: 5,
        maxPerIpDay: 5,
        maxGlobalDay: 4,
        nowMs: t0 + 5000,
      });
      expect(globalBlocked.ok).toBe(false);
      if (!globalBlocked.ok) {
        expect(globalBlocked.scope).toBe("global_day");
      }
    });
  });

  describe("P0-1/P1: Legacy chat build-log writers neutralized", () => {
    test("runtime.ts, worker/index.ts, and tutor-session/message never interpolate raw user text into build logs", () => {
      const runtimeSource = readFileSync(path.resolve(process.cwd(), "apps/web/lib/runtime.ts"), "utf8");
      const workerSource = readFileSync(path.resolve(process.cwd(), "apps/worker/src/index.ts"), "utf8");
      const tutorSessionRoute = readFileSync(
        path.resolve(process.cwd(), "apps/web/app/api/projects/[id]/tutor-session/message/route.ts"),
        "utf8",
      );
      const migrationSource = readFileSync(
        path.resolve(process.cwd(), "supabase/migrations/20261209193000_rls_hardening_and_billing_readonly.sql"),
        "utf8",
      );

      expect(runtimeSource).not.toContain("message: `User message: ${input.message}`");
      expect(runtimeSource).not.toContain("reply generated for: ${input.message");
      expect(runtimeSource).toContain("reply generated for: a private tutor chat turn");

      expect(workerSource).not.toContain("reply generated for: ${userMessage");
      expect(workerSource).toContain("AI Tutor reply generated for: a private tutor chat turn");

      expect(tutorSessionRoute).not.toContain("Tutor session message: ${");

      expect(migrationSource).toContain("message ILIKE '%reply generated for:%'");
      expect(migrationSource).toContain("anonymous_rate_limit_events");
      expect(migrationSource).toContain("ALTER TABLE public.anonymous_rate_limit_events ENABLE ROW LEVEL SECURITY");
    });
  });

  describe("P1 Billing: checkout session_id ownership & active-subscription guard", () => {
    test("syncBillingFromCheckoutSession rejects hijacked session_id belonging to another user", async () => {
      mockStripeCheckoutRetrieve.mockResolvedValue({
        id: "cs_victim_123",
        mode: "subscription",
        metadata: { userId: "profile_victim" },
        subscription: {
          id: "sub_victim_123",
          customer: "cus_victim_123",
          status: "trialing",
          cancel_at_period_end: false,
          trial_end: 1_800_000_000,
          current_period_end: 1_800_000_000,
          metadata: { userId: "profile_victim" },
          items: { data: [{ price: { id: "price_month_wave2" } }] },
        },
      });

      await expect(
        syncBillingFromCheckoutSession({
          userId: "profile_attacker",
          sessionId: "cs_victim_123",
        }),
      ).rejects.toThrow("STRIPE_SESSION_OWNERSHIP_MISMATCH");

      expect(mockRuntimeUpsertBillingSubscription).not.toHaveBeenCalled();
    });

    test("syncBillingFromCheckoutSession succeeds when session metadata matches userId", async () => {
      mockStripeCheckoutRetrieve.mockResolvedValue({
        id: "cs_owner_123",
        mode: "subscription",
        metadata: { userId: "profile_owner_1" },
        subscription: {
          id: "sub_owner_123",
          customer: "cus_owner_123",
          status: "trialing",
          cancel_at_period_end: false,
          trial_end: 1_800_000_000,
          current_period_end: 1_800_000_000,
          metadata: { userId: "profile_owner_1" },
          items: { data: [{ price: { id: "price_month_wave2" } }] },
        },
      });
      mockRuntimeUpsertBillingSubscription.mockResolvedValue({
        userId: "profile_owner_1",
        status: "trialing",
        stripeSubscriptionId: "sub_owner_123",
      });

      const synced = await syncBillingFromCheckoutSession({
        userId: "profile_owner_1",
        sessionId: "cs_owner_123",
      });

      expect(synced.status).toBe("trialing");
      expect(mockRuntimeUpsertBillingSubscription).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "profile_owner_1",
          stripeSubscriptionId: "sub_owner_123",
        }),
      );
    });

    test("POST /api/billing/checkout blocks learners with an active subscription with HTTP 409", async () => {
      const activeProfile = makeProfile();
      mockGetAuthSeed.mockResolvedValue({
        userId: "clerk_owner_1",
        name: "Jordan Ellis",
        email: "private-jordan@example.com",
        avatarUrl: null,
        handleBase: "jordan-ellis",
      });
      mockRuntimeGetOrCreateProfile.mockResolvedValue(activeProfile);
      mockRuntimeGetBillingSubscription.mockResolvedValue({
        userId: activeProfile.id,
        status: "active",
        stripeCustomerId: "cus_owner_123",
        stripeSubscriptionId: "sub_active_123",
      });

      const res = await billingCheckoutPost(
        new MockNextRequest("https://myaiskilltutor.com/api/billing/checkout", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ returnTo: "/dashboard" }),
        }) as never,
      );
      const body = await res.json();

      expect(res.status).toBe(409);
      expect(body.ok).toBe(false);
      expect(body.error.code).toBe("BILLING_SUBSCRIPTION_ALREADY_ACTIVE");
      expect(mockStripeCheckoutCreate).not.toHaveBeenCalled();
    });

    test("createStripeCheckoutSession omits repeat trial_period_days for a returning canceled subscriber", async () => {
      const returningProfile = makeProfile({ contactEmail: null });
      mockRuntimeGetOrCreateProfile.mockResolvedValue(returningProfile);
      mockRuntimeGetBillingSubscription.mockResolvedValue({
        userId: returningProfile.id,
        status: "canceled",
        stripeCustomerId: "cus_owner_123",
        stripeSubscriptionId: "sub_old_123",
      });
      mockStripeCheckoutCreate.mockResolvedValue({
        id: "cs_returning_1",
        url: "https://checkout.stripe.com/pay/cs_returning_1",
      });

      await createStripeCheckoutSession({
        userId: returningProfile.id,
        email: null,
        returnTo: "/dashboard",
        plan: "month",
      });

      expect(mockStripeCheckoutCreate).toHaveBeenCalledTimes(1);
      const stripeArgs = mockStripeCheckoutCreate.mock.calls[0]?.[0];
      expect(stripeArgs.subscription_data.trial_period_days).toBeUndefined();
    });
  });

  describe("Ember P1/P2 Mobile CSP, Desktop Header & /map/<id> UI fixes", () => {
    test("CSP connect-src allows mobile Meta CAPI / conversion beacon hosts", async () => {
      const entries = await nextConfig.headers?.();
      const globalHeaders = entries?.find((e) => e.source === "/(.*)")?.headers ?? [];
      const csp = globalHeaders.find((h) => h.key === "Content-Security-Policy")?.value ?? "";
      const connectSrc = csp
        .split(";")
        .map((d) => d.trim())
        .find((d) => d.startsWith("connect-src")) ?? "";

      expect(connectSrc).toContain("https://*.conversionsapigateway.com");
      expect(connectSrc).toContain("https://mpc-pilot-1-s6uit34pua-uc.a.run.app");
    });

    test("desktop header renders Log in once in header actions (no duplicate inside .rm-nav)", () => {
      const html = renderToStaticMarkup(createElement(RemapSiteHeader, { signedIn: false }));
      const navMatch = html.match(/<nav class="rm-nav"[^>]*>([\s\S]*?)<\/nav>/);
      expect(navMatch).toBeTruthy();
      expect(navMatch?.[1]).not.toContain("Log in");
      expect(navMatch?.[1]).toContain('href="/gallery"');
      expect(html).toContain('data-testid="nav-log-in"');
      expect(html.match(/data-testid="nav-auth-mobile"/g)).toHaveLength(1);
    });

    test("/map/<id> formats raw kebab-case previousField slugs cleanly and renders solid route SVG", () => {
      expect(formatCareerMapFieldLabel("healthcare-ops")).toBe("Healthcare Ops");
      expect(formatCareerMapFieldLabel("it_support")).toBe("IT Support");
      expect(formatCareerMapFieldLabel("Game Studio")).toBe("Game Studio");

      const healthcareMap: CareerMap = {
        ...EXAMPLE_CAREER_MAP,
        person: {
          ...EXAMPLE_CAREER_MAP.person,
          previousField: "healthcare-ops",
        },
      };

      const html = renderToStaticMarkup(
        createElement(CareerMapResult, {
          mapId: "map-hc-1",
          token: "tok_healthcare_1234567890",
          map: healthcareMap,
          source: "describe",
          hasEmail: false,
          signedIn: false,
          viewer: "owner",
          shareUrl: "https://myaiskilltutor.com/map/tok_healthcare_1234567890",
        }),
      );

      expect(html).toContain("Healthcare Ops");
      expect(html).not.toContain(">healthcare-ops<");
      expect(html).not.toContain("rm-routemap--animate");
    });
  });
});
