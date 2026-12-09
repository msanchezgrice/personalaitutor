import { beforeEach, describe, expect, test, vi } from "vitest";
import type Stripe from "stripe";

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

import { relayFirstPaidInvoiceConversion } from "@/lib/billing-conversion-relay";
import { parseGaClientId } from "@/lib/ga4-server";

describe("billing conversion relay (Meta CAPI Purchase + Subscribe & GA4 MP)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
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
});
