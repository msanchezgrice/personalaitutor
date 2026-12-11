import { beforeEach, describe, expect, test, vi } from "vitest";

const {
  mockGetAuthSeed,
  mockGetUserId,
  mockCreateStripeCheckoutSession,
  mockCreateStripePortalSession,
  mockConstructStripeWebhookEvent,
  mockHandleStripeWebhookEvent,
  mockRecordPersistedFunnelEvent,
} = vi.hoisted(() => ({
  mockGetAuthSeed: vi.fn(),
  mockGetUserId: vi.fn(),
  mockCreateStripeCheckoutSession: vi.fn(),
  mockCreateStripePortalSession: vi.fn(),
  mockConstructStripeWebhookEvent: vi.fn(),
  mockHandleStripeWebhookEvent: vi.fn(),
  mockRecordPersistedFunnelEvent: vi.fn(),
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
}), { virtual: true });

vi.mock("@/lib/auth", () => ({
  getAuthSeed: mockGetAuthSeed,
}));

vi.mock("@/lib/api", () => ({
  getUserId: mockGetUserId,
}));

vi.mock("@/lib/stripe-server", () => ({
  createStripeCheckoutSession: mockCreateStripeCheckoutSession,
  createStripePortalSession: mockCreateStripePortalSession,
  constructStripeWebhookEvent: mockConstructStripeWebhookEvent,
  handleStripeWebhookEvent: mockHandleStripeWebhookEvent,
}));

vi.mock("@/lib/funnel-events-server", () => ({
  recordPersistedFunnelEvent: mockRecordPersistedFunnelEvent,
}));

import { POST as checkoutPost } from "../../apps/web/app/api/billing/checkout/route";
import { POST as portalPost } from "../../apps/web/app/api/billing/portal/route";
import { POST as webhookPost } from "../../apps/web/app/api/billing/webhook/route";

describe("billing routes", () => {
  beforeEach(() => {
    mockGetAuthSeed.mockReset();
    mockGetUserId.mockReset();
    mockCreateStripeCheckoutSession.mockReset();
    mockCreateStripePortalSession.mockReset();
    mockConstructStripeWebhookEvent.mockReset();
    mockHandleStripeWebhookEvent.mockReset();
    mockRecordPersistedFunnelEvent.mockReset();
  });

  test("checkout rejects unauthenticated requests", async () => {
    mockGetAuthSeed.mockResolvedValue(null);
    mockGetUserId.mockReturnValue(null);

    const response = await checkoutPost(
      new MockNextRequest("http://localhost/api/billing/checkout", {
        method: "POST",
        body: JSON.stringify({ returnTo: "/dashboard/chat" }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("UNAUTHENTICATED");
  });

  test("checkout returns a hosted stripe session url for authenticated users", async () => {
    mockGetAuthSeed.mockResolvedValue({
      userId: "user_123",
      name: "Billing User",
      email: "billing@example.com",
      avatarUrl: null,
      handleBase: "billing-user",
    });
    mockCreateStripeCheckoutSession.mockResolvedValue({
      profile: {
        id: "profile_123",
        acquisition: undefined,
      },
      session: {
        id: "cs_test_123",
        url: "https://checkout.stripe.com/pay/cs_test_123",
      },
    });

    const response = await checkoutPost(
      new MockNextRequest("http://localhost/api/billing/checkout", {
        method: "POST",
        headers: {
          "user-agent": "Mozilla/5.0 TestBrowser/1.0",
          "x-forwarded-for": "203.0.113.42, 10.0.0.1",
          cookie: "_fbp=fb.1.1700000000.123456; _fbc=fb.1.1700000000.IwAR123",
        },
        body: JSON.stringify({ returnTo: "/dashboard/chat" }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.url).toBe("https://checkout.stripe.com/pay/cs_test_123");
    expect(body.plan).toBe("career_switch_90d");
    expect(mockCreateStripeCheckoutSession).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user_123",
        returnTo: "/dashboard/chat",
        plan: "career_switch_90d",
        clientUserAgent: "Mozilla/5.0 TestBrowser/1.0",
        clientIpAddress: "203.0.113.42",
        fbp: "fb.1.1700000000.123456",
        fbc: "fb.1.1700000000.IwAR123",
      }),
    );
  });

  test("checkout returns 409 when checkout creation is already in progress", async () => {
    mockGetAuthSeed.mockResolvedValue({
      userId: "user_busy",
      name: "Busy User",
      email: "busy@example.com",
      avatarUrl: null,
      handleBase: "busy-user",
    });
    mockCreateStripeCheckoutSession.mockRejectedValue(new Error("BILLING_CHECKOUT_IN_PROGRESS"));

    const response = await checkoutPost(
      new MockNextRequest("http://localhost/api/billing/checkout", {
        method: "POST",
        body: JSON.stringify({ returnTo: "/dashboard" }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("BILLING_CHECKOUT_IN_PROGRESS");
  });

  test.each([
    ["billingInterval year", { billingInterval: "year" }],
    ["plan year", { plan: "year" }],
    ["plan year with billingInterval year", { plan: "year", billingInterval: "year" }],
  ])("checkout refuses a new annual checkout (%s): the annual plan is no longer offered", async (_label, payload) => {
    mockGetAuthSeed.mockResolvedValue({
      userId: "user_annual",
      name: "Annual User",
      email: "annual@example.com",
      avatarUrl: null,
      handleBase: "annual-user",
    });

    const response = await checkoutPost(
      new MockNextRequest("http://localhost/api/billing/checkout", {
        method: "POST",
        body: JSON.stringify({ returnTo: "/dashboard/proof", ...payload }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("BILLING_PLAN_NOT_OFFERED");
    expect(body.error.message).toMatch(/annual plan is no longer offered/i);
    expect(body.error.message).toContain("90-Day Career Switch");
    expect(mockCreateStripeCheckoutSession).not.toHaveBeenCalled();
    expect(mockRecordPersistedFunnelEvent).not.toHaveBeenCalled();
  });

  test("checkout still starts the default pass when plan career_switch_90d arrives with billingInterval year", async () => {
    mockGetAuthSeed.mockResolvedValue({
      userId: "user_pass",
      name: "Pass User",
      email: "pass@example.com",
      avatarUrl: null,
      handleBase: "pass-user",
    });
    mockCreateStripeCheckoutSession.mockResolvedValue({
      profile: { id: "profile_pass", acquisition: undefined },
      session: { id: "cs_test_pass", url: "https://checkout.stripe.com/pay/cs_test_pass" },
    });

    const response = await checkoutPost(
      new MockNextRequest("http://localhost/api/billing/checkout", {
        method: "POST",
        body: JSON.stringify({ plan: "career_switch_90d", billingInterval: "year" }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.plan).toBe("career_switch_90d");
    expect(mockCreateStripeCheckoutSession).toHaveBeenCalledWith(expect.objectContaining({ plan: "career_switch_90d" }));
  });

  test("checkout forwards reminder resume metadata when a billing reminder link restarts checkout", async () => {
    mockGetAuthSeed.mockResolvedValue({
      userId: "user_123",
      name: "Billing User",
      email: "billing@example.com",
      avatarUrl: null,
      handleBase: "billing-user",
    });
    mockCreateStripeCheckoutSession.mockResolvedValue({
      profile: {
        id: "profile_123",
        acquisition: undefined,
      },
      session: {
        id: "cs_test_resume_123",
        url: "https://checkout.stripe.com/pay/cs_test_resume_123",
      },
    });

    const response = await checkoutPost(
      new MockNextRequest("http://localhost/api/billing/checkout", {
        method: "POST",
        body: JSON.stringify({
          returnTo: "/dashboard/projects",
          resumeEmailDeliveryId: "delivery_123",
          resumeEmailCampaignKey: "billing_checkout_reminder_24h",
        }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(mockCreateStripeCheckoutSession).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user_123",
        returnTo: "/dashboard/projects",
        resumeEmailDeliveryId: "delivery_123",
        resumeEmailCampaignKey: "billing_checkout_reminder_24h",
      }),
    );
  });

  test("portal returns a hosted customer portal url", async () => {
    mockGetAuthSeed.mockResolvedValue({
      userId: "user_123",
      name: "Billing User",
      email: "billing@example.com",
      avatarUrl: null,
      handleBase: "billing-user",
    });
    mockCreateStripePortalSession.mockResolvedValue({
      url: "https://billing.stripe.com/session/test_123",
    });

    const response = await portalPost(
      new MockNextRequest("http://localhost/api/billing/portal", {
        method: "POST",
        body: JSON.stringify({ returnTo: "/dashboard/profile" }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.url).toBe("https://billing.stripe.com/session/test_123");
  });

  test("portal rejects signed-out requests with 401 and never calls Stripe", async () => {
    mockGetAuthSeed.mockResolvedValue(null);
    mockGetUserId.mockReturnValue(null);

    const response = await portalPost(
      new MockNextRequest("http://localhost/api/billing/portal", {
        method: "POST",
        body: JSON.stringify({ returnTo: "/dashboard" }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("UNAUTHENTICATED");
    expect(mockCreateStripePortalSession).not.toHaveBeenCalled();
  });

  test("portal answers 409 when the learner has no Stripe customer", async () => {
    mockGetAuthSeed.mockResolvedValue({ userId: "user_123", name: "Billing User", email: null, avatarUrl: null, handleBase: "b" });
    mockCreateStripePortalSession.mockRejectedValue(new Error("BILLING_CUSTOMER_NOT_FOUND"));

    const response = await portalPost(
      new MockNextRequest("http://localhost/api/billing/portal", {
        method: "POST",
        body: JSON.stringify({ returnTo: "/dashboard/map" }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.error.code).toBe("BILLING_CUSTOMER_NOT_FOUND");
    expect(mockCreateStripePortalSession.mock.calls[0][0]).toMatchObject({ userId: "user_123", returnTo: "/dashboard/map" });
  });

  test("webhook rejects invalid signatures", async () => {
    mockConstructStripeWebhookEvent.mockImplementation(() => {
      throw new Error("bad signature");
    });

    const response = await webhookPost(
      new MockNextRequest("http://localhost/api/billing/webhook", {
        method: "POST",
        headers: {
          "stripe-signature": "t=1,v1=bad",
        },
        body: "{}",
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("STRIPE_WEBHOOK_INVALID");
  });

  test("webhook returns synced billing state when subscription sync succeeds", async () => {
    mockConstructStripeWebhookEvent.mockReturnValue({
      id: "evt_123",
      type: "customer.subscription.updated",
    });
    mockHandleStripeWebhookEvent.mockResolvedValue({
      status: "trialing",
    });

    const response = await webhookPost(
      new MockNextRequest("http://localhost/api/billing/webhook", {
        method: "POST",
        headers: {
          "stripe-signature": "t=1,v1=ok",
        },
        body: "{}",
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.eventType).toBe("customer.subscription.updated");
    expect(body.syncedStatus).toBe("trialing");
  });
});
