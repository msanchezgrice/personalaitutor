import { beforeEach, describe, expect, test, vi } from "vitest";
import type Stripe from "stripe";
import { getState, resetStateForTests } from "../../packages/shared/src/store";

const { mockLimit, mockRecordFunnel, mockCapturePosthog } = vi.hoisted(() => ({
  mockLimit: vi.fn(),
  mockRecordFunnel: vi.fn(),
  mockCapturePosthog: vi.fn(),
}));

vi.mock("@/lib/supabase-admin", () => ({
  getSupabaseAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            limit: mockLimit,
          }),
        }),
      }),
    }),
  }),
}));

vi.mock("@/lib/funnel-events-server", () => ({
  recordPersistedFunnelEvent: mockRecordFunnel,
}));

vi.mock("@/lib/posthog-server", () => ({
  captureServerPosthogEvent: mockCapturePosthog,
}));

import { relayFirstPaidInvoiceConversion, relayPaidPassConversion } from "@/lib/billing-conversion-relay";
import { parseGaClientId } from "@/lib/ga4-server";

describe("billing conversion relay (Meta CAPI Purchase + Subscribe & GA4 MP)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    resetStateForTests();
    process.env = { ...originalEnv };
    mockLimit.mockReset().mockResolvedValue({ data: [], error: null });
    mockRecordFunnel.mockReset().mockResolvedValue(undefined);
    mockCapturePosthog.mockReset().mockResolvedValue(undefined);
  });

  test("parseGaClientId extracts client_id from _ga cookie and bare ids", () => {
    expect(parseGaClientId("GA1.1.1234567890.1700000000")).toBe("1234567890.1700000000");
    expect(parseGaClientId("GA1.2.987654.1700000001")).toBe("987654.1700000001");
    expect(parseGaClientId("1234567890.1700000000")).toBe("1234567890.1700000000");
    expect(parseGaClientId("invalid")).toBeNull();
  });

  test("skips zero-dollar trial invoices", async () => {
    const res = await relayFirstPaidInvoiceConversion({
      userId: "user_1",
      profile: { id: "prof_1", contactEmail: "a@example.com" },
      invoice: { id: "in_trial_0", status: "paid", amount_paid: 0, currency: "usd" } as unknown as Stripe.Invoice,
    });
    expect(res).toEqual({ skipped: true, reason: "INVOICE_NOT_ELIGIBLE" });
    expect(mockRecordFunnel).not.toHaveBeenCalled();
  });

  test("sends Purchase and Subscribe ($49.99) to Meta CAPI and purchase to GA4 MP on first paid invoice", async () => {
    process.env.META_PIXEL_ID = "1245045833736130";
    process.env.META_CONVERSIONS_ACCESS_TOKEN = "meta_capi_secret";
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = "G-537WWFYHRQ";
    process.env.GA4_MEASUREMENT_PROTOCOL_API_SECRET = "ga4_mp_secret";
    process.env.NEXT_PUBLIC_APP_URL = "https://www.myaiskilltutor.com";

    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ events_received: 2 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await relayFirstPaidInvoiceConversion({
      userId: "user_1",
      profile: {
        id: "prof_1",
        contactEmail: "Learner@Example.com",
        acquisition: {
          first: {
            utmSource: "facebook",
            utmMedium: "paid_social",
            utmCampaign: "aitutor_leads",
            fbclid: "fbclid_abc",
            capturedAt: "2026-12-01T12:00:00.000Z",
          },
          last: {
            utmSource: "facebook",
            utmMedium: "paid_social",
            utmCampaign: "aitutor_leads",
            utmContent: "aitutor-ad-1",
            fbclid: "fbclid_abc",
            capturedAt: "2026-12-01T12:00:00.000Z",
          },
        },
      },
      invoice: {
        id: "in_paid_1",
        status: "paid",
        amount_paid: 4999,
        currency: "usd",
        billing_reason: "subscription_cycle",
        status_transitions: { paid_at: 1_765_200_000 },
        parent: {
          subscription_details: {
            subscription: "sub_123",
          },
        },
      } as unknown as Stripe.Invoice,
      subscription: {
        id: "sub_123",
        items: { data: [{ price: { id: "price_monthly_4999" } }] },
      } as unknown as Stripe.Subscription,
    });

    expect(res.skipped).toBe(false);
    expect(res.relays).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ provider: "meta", delivered: true }),
        expect.objectContaining({ provider: "ga4", delivered: true }),
      ]),
    );

    const metaCall = fetchMock.mock.calls.find(([url]) => String(url).includes("graph.facebook.com/v19.0/1245045833736130/events"));
    expect(metaCall).toBeTruthy();
    const metaBody = JSON.parse(String(metaCall?.[1]?.body));
    expect(metaBody.data).toHaveLength(2);
    expect(metaBody.data[0]).toMatchObject({
      event_name: "Purchase",
      event_id: "invoice_paid_in_paid_1",
      custom_data: {
        value: 49.99,
        currency: "USD",
        order_id: "in_paid_1",
        content_ids: ["price_monthly_4999"],
      },
    });
    expect(metaBody.data[1]).toMatchObject({
      event_name: "Subscribe",
      event_id: "invoice_paid_subscribe_in_paid_1",
      custom_data: {
        value: 49.99,
        currency: "USD",
        predicted_ltv: 49.99,
        order_id: "in_paid_1",
      },
    });
    expect(metaBody.data[0].user_data.em).toMatch(/^[a-f0-9]{64}$/);
    expect(metaBody.data[0].user_data.external_id).toMatch(/^[a-f0-9]{64}$/);
    expect(metaBody.data[0].user_data.fbc).toMatch(/^fb\.1\.\d+\.fbclid_abc$/);

    const ga4Calls = fetchMock.mock.calls.filter(([url]) => String(url).includes("www.google-analytics.com/mp/collect"));
    expect(ga4Calls).toHaveLength(2);
    const ga4Names = ga4Calls.map(([, init]) => JSON.parse(String(init?.body)).events[0].name);
    expect(ga4Names).toEqual(["purchase", "billing_first_paid_invoice"]);
  });

  test("sends Meta CAPI Purchase ($99 USD, no Subscribe) and GA4 MP purchase with plan=career_switch_90d for 90-day pass", async () => {
    process.env.META_PIXEL_ID = "1245045833736130";
    process.env.META_CONVERSIONS_ACCESS_TOKEN = "meta_capi_secret";
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = "G-537WWFYHRQ";
    process.env.GA4_MEASUREMENT_PROTOCOL_API_SECRET = "ga4_mp_secret";
    process.env.NEXT_PUBLIC_APP_URL = "https://www.myaiskilltutor.com";

    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ events_received: 1 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await relayPaidPassConversion({
      userId: "user_pass_1",
      profile: {
        id: "prof_pass_1",
        contactEmail: "PassBuyer@Example.com",
        acquisition: {
          last: {
            utmSource: "facebook",
            utmMedium: "paid_social",
            utmCampaign: "pass_90d",
            fbclid: "fbclid_pass_1",
            capturedAt: "2026-12-09T12:00:00.000Z",
          },
        },
      },
      session: {
        id: "cs_live_pass_90d_1",
        amountTotal: 9900,
        currency: "usd",
        paymentStatus: "paid",
        created: 1_765_300_000,
        paidAtUnix: 1_765_300_010,
        priceId: "price_1UkvLQBtpRI57wXoeoz6OHQy",
        paymentIntentId: "pi_pass_1",
        clientUserAgent: "Mozilla/5.0 PassBuyer/1.0",
        clientIpAddress: "198.51.100.14",
        fbp: "fb.1.1765300000.987654321",
        fbc: "fb.1.1765300000.fbclid_pass_1",
        testEventCode: "TEST999",
      },
      plan: "career_switch_90d",
    });

    expect(res.skipped).toBe(false);
    expect(res.eventId).toBe("pass_purchase_cs_live_pass_90d_1");
    expect(res.relays).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ provider: "meta", delivered: true }),
        expect.objectContaining({ provider: "ga4", delivered: true }),
      ]),
    );

    const metaCall = fetchMock.mock.calls.find(([url]) => String(url).includes("graph.facebook.com/v19.0/1245045833736130/events"));
    const metaBody = JSON.parse(String(metaCall?.[1]?.body));
    expect(metaBody.test_event_code).toBe("TEST999");
    expect(metaBody.data).toHaveLength(1);
    expect(metaBody.data[0]).toMatchObject({
      event_name: "Purchase",
      event_id: "pass_purchase_cs_live_pass_90d_1",
      custom_data: {
        value: 99,
        currency: "USD",
        order_id: "cs_live_pass_90d_1",
        content_type: "product",
        plan: "career_switch_90d",
      },
      user_data: {
        client_user_agent: "Mozilla/5.0 PassBuyer/1.0",
        client_ip_address: "198.51.100.14",
        fbp: "fb.1.1765300000.987654321",
        fbc: "fb.1.1765300000.fbclid_pass_1",
      },
    });
    expect(metaBody.data[0].event_name).not.toBe("Subscribe");

    const ga4Calls = fetchMock.mock.calls.filter(([url]) => String(url).includes("www.google-analytics.com/mp/collect"));
    expect(ga4Calls).toHaveLength(1);
    const ga4Event = JSON.parse(String(ga4Calls[0]?.[1]?.body)).events[0];
    expect(ga4Event.name).toBe("purchase");
    expect(ga4Event.params).toMatchObject({
      value: 99,
      currency: "USD",
      transaction_id: "cs_live_pass_90d_1",
      plan: "career_switch_90d",
    });
  });

  test("relayPaidPassConversion is idempotent on repeat calls, skips unpaid sessions, and retries Meta CAPI on failure", async () => {
    process.env.META_PIXEL_ID = "1245045833736130";
    process.env.META_CONVERSIONS_ACCESS_TOKEN = "meta_capi_secret";
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = "G-537WWFYHRQ";
    process.env.GA4_MEASUREMENT_PROTOCOL_API_SECRET = "ga4_mp_secret";

    const unpaid = await relayPaidPassConversion({
      userId: "user_pass_1",
      profile: { id: "prof_pass_1" },
      session: {
        id: "cs_unpaid",
        amountTotal: 9900,
        currency: "usd",
        paymentStatus: "unpaid",
      },
    });
    expect(unpaid).toEqual({ skipped: true, reason: "PASS_PAYMENT_NOT_ELIGIBLE" });

    // First call: Meta CAPI fails (500 on both inline attempts), GA4 succeeds.
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes("graph.facebook.com")) {
        return new Response(JSON.stringify({ error: { message: "Meta down" } }), { status: 500 });
      }
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

    const firstTry = await relayPaidPassConversion({
      userId: "user_pass_1",
      profile: { id: "prof_pass_1", contactEmail: "retry@example.com" },
      session: {
        id: "cs_retry_meta_1",
        amountTotal: 9900,
        currency: "usd",
        paymentStatus: "paid",
        clientUserAgent: "Mozilla/5.0 RetryAgent/1.0",
      },
    });

    expect(firstTry.skipped).toBe(false);
    expect(firstTry.funnelRecorded).toBe(true);
    expect(firstTry.relays).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ provider: "meta", delivered: false }),
        expect.objectContaining({ provider: "ga4", delivered: true }),
      ]),
    );
    expect(warnSpy).toHaveBeenCalled();
    expect(mockCapturePosthog).toHaveBeenCalledTimes(1);

    const metaDeliveryBeforeRetry = getState().billingConversionDeliveries.find(
      (d) => d.eventId === "pass_purchase_cs_retry_meta_1" && d.provider === "meta",
    );
    expect(metaDeliveryBeforeRetry?.status).toBe("failed");

    // Second call (e.g. webhook or success page): does NOT double-record funnel or resend GA4,
    // DOES retry Meta CAPI because it failed previously.
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes("graph.facebook.com")) {
        return new Response(JSON.stringify({ events_received: 1, fbtrace_id: "trace_ok" }), { status: 200 });
      }
      return new Response(null, { status: 204 });
    });

    const secondTry = await relayPaidPassConversion({
      userId: "user_pass_1",
      profile: { id: "prof_pass_1", contactEmail: "retry@example.com" },
      session: {
        id: "cs_retry_meta_1",
        amountTotal: 9900,
        currency: "usd",
        paymentStatus: "paid",
        clientUserAgent: "Mozilla/5.0 RetryAgent/1.0",
      },
    });

    expect(secondTry.skipped).toBe(false);
    expect(secondTry.funnelRecorded).toBe(false);
    expect(secondTry.relays).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ provider: "meta", delivered: true }),
        expect.objectContaining({ provider: "ga4", delivered: true, reason: "ALREADY_DELIVERED" }),
      ]),
    );
    expect(infoSpy).toHaveBeenCalledWith(
      "[billing-relay] meta capi delivered",
      expect.stringContaining("events_received"),
    );
    expect(mockCapturePosthog).toHaveBeenCalledTimes(1);

    // Third call: everything is already sent -> skips cleanly.
    const thirdTry = await relayPaidPassConversion({
      userId: "user_pass_1",
      profile: { id: "prof_pass_1", contactEmail: "retry@example.com" },
      session: {
        id: "cs_retry_meta_1",
        amountTotal: 9900,
        currency: "usd",
        paymentStatus: "paid",
        clientUserAgent: "Mozilla/5.0 RetryAgent/1.0",
      },
    });
    expect(thirdTry.skipped).toBe(true);
    expect(thirdTry.reason).toBe("PASS_PURCHASE_ALREADY_RECORDED");
  });

  test("a QA purchase (traffic_type=qa) records the row and sends nothing to Meta or GA4", async () => {
    process.env.META_PIXEL_ID = "1245045833736130";
    process.env.META_CONVERSIONS_ACCESS_TOKEN = "meta_capi_secret";
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = "G-537WWFYHRQ";
    process.env.GA4_MEASUREMENT_PROTOCOL_API_SECRET = "ga4_mp_secret";
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await relayPaidPassConversion({
      userId: "user_qa_1",
      profile: { id: "prof_qa_1", acquisition: { last: { utmSource: "qa", utmContent: "offer-career-switch-99", adId: "120200003", utmId: "120200001" } } },
      session: { id: "cs_test_qa_1", amountTotal: 9900, currency: "usd", paymentStatus: "paid", created: 1_765_300_000, trafficType: "qa" },
      plan: "career_switch_90d",
    });

    expect(res).toMatchObject({ skipped: true, reason: "QA_TRAFFIC" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(res).toMatchObject({ funnelRecorded: true });
  });

  test("a QA subscription (subscription metadata traffic_type=qa) records a stamped first-paid row and sends nothing to Meta, Google Ads or GA4", async () => {
    process.env.META_PIXEL_ID = "1245045833736130";
    process.env.META_CONVERSIONS_ACCESS_TOKEN = "meta_capi_secret";
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = "G-537WWFYHRQ";
    process.env.GA4_MEASUREMENT_PROTOCOL_API_SECRET = "ga4_mp_secret";
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const store = await import("@/lib/billing-store");
    const claim = vi.spyOn(store, "claimUniqueBillingFunnelEvent");

    const res = await relayFirstPaidInvoiceConversion({
      userId: "user_qa_sub",
      profile: { id: "prof_qa_sub", acquisition: { last: { utmSource: "qa", adId: "120200003", utmId: "120200001", gclid: "gclid_qa" } } },
      invoice: {
        id: "in_qa_1",
        status: "paid",
        amount_paid: 4999,
        currency: "usd",
        billing_reason: "subscription_cycle",
        status_transitions: { paid_at: 1_765_200_000 },
        parent: { subscription_details: { subscription: "sub_qa" } },
      } as unknown as Stripe.Invoice,
      subscription: { id: "sub_qa", metadata: { traffic_type: "qa" }, items: { data: [{ price: { id: "price_monthly_4999" } }] } } as unknown as Stripe.Subscription,
    });

    expect(res).toMatchObject({ skipped: true, reason: "QA_TRAFFIC" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mockCapturePosthog).not.toHaveBeenCalled();
    expect(claim).toHaveBeenCalledWith(
      expect.objectContaining({ properties: expect.objectContaining({ traffic_type: "qa", ad_id: "120200003", utm_id: "120200001" }) }),
    );
  });

  test("a malformed session fbc or an oversized stored click id never reaches Meta", async () => {
    process.env.META_PIXEL_ID = "1245045833736130";
    process.env.META_CONVERSIONS_ACCESS_TOKEN = "meta_capi_secret";
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const send = (fbclid: string, fbc: string | null, id: string) =>
      relayPaidPassConversion({
        userId: `user_${id}`,
        profile: { id: `prof_${id}`, acquisition: { last: { utmSource: "facebook", fbclid, capturedAt: "2026-12-10T12:00:00.000Z" } } },
        session: { id: `cs_${id}`, amountTotal: 9900, currency: "usd", paymentStatus: "paid", created: 1_765_300_000, fbc },
        plan: "career_switch_90d",
      });
    await send("A".repeat(600), `fb.1.1765300000.${"B".repeat(600)}`, "long");
    await send("IwGood_1", "fb.1.not-a-time.x", "bad");
    const bodies = fetchMock.mock.calls
      .filter(([url]) => String(url).includes("graph.facebook.com"))
      .map(([, init]) => JSON.parse(String(init?.body)).data[0].user_data);
    expect(bodies).toHaveLength(2);
    expect(bodies[0].fbc).toBeUndefined();
    expect(bodies[1].fbc).toBe(`fb.1.${Date.parse("2026-12-10T12:00:00.000Z")}.IwGood_1`);
  });
});
