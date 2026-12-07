import { afterEach, describe, expect, test, vi } from "vitest";
import { captureServerPosthogEvent } from "@/lib/posthog-server";

describe("captureServerPosthogEvent", () => {
  const originalKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const originalHost = process.env.NEXT_PUBLIC_POSTHOG_HOST;

  afterEach(() => {
    process.env.NEXT_PUBLIC_POSTHOG_KEY = originalKey;
    process.env.NEXT_PUBLIC_POSTHOG_HOST = originalHost;
    vi.restoreAllMocks();
  });

  test("skips cleanly without throwing when API key is missing", async () => {
    delete process.env.NEXT_PUBLIC_POSTHOG_KEY;
    delete process.env.POSTHOG_PROJECT_API_KEY;
    const fetchMock = vi.fn();

    const result = await captureServerPosthogEvent({
      event: "billing_checkout_started",
      distinctId: "visitor_1",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(result).toEqual({ sent: false, reason: "missing_api_key" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("sends PostHog capture payload with $insert_id deduplication and non-empty properties", async () => {
    process.env.NEXT_PUBLIC_POSTHOG_KEY = "phc_test_key";
    process.env.NEXT_PUBLIC_POSTHOG_HOST = "https://us.i.posthog.com/";

    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });

    const result = await captureServerPosthogEvent({
      event: "billing_first_paid_invoice",
      distinctId: "user_123",
      insertId: "first_paid_invoice_in_1",
      timestamp: "2026-12-07T12:00:00.000Z",
      properties: {
        revenue: 49.99,
        currency: "USD",
        emptyValue: "",
        skipped: undefined,
      },
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(result).toEqual({ sent: true, status: 200 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://us.i.posthog.com/capture/");
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      api_key: "phc_test_key",
      event: "billing_first_paid_invoice",
      distinct_id: "user_123",
      timestamp: "2026-12-07T12:00:00.000Z",
      properties: {
        revenue: 49.99,
        currency: "USD",
        $insert_id: "first_paid_invoice_in_1",
        $lib: "aitutor-server",
      },
    });
    expect(body.properties).not.toHaveProperty("emptyValue");
    expect(body.properties).not.toHaveProperty("skipped");
  });

  test("returns failure status without throwing on network error", async () => {
    process.env.NEXT_PUBLIC_POSTHOG_KEY = "phc_test_key";
    const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));

    const result = await captureServerPosthogEvent({
      event: "career_map_created",
      distinctId: "visitor_2",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(result).toEqual({ sent: false, reason: "network down" });
  });
});
