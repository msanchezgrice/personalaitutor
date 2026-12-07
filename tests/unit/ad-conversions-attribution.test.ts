import vm from "node:vm";
import { describe, expect, test } from "vitest";
import { buildServerConversionPayload } from "@/lib/ad-conversions";
import { ATTRIBUTION_STORAGE_KEY, attributionCaptureScript } from "@/lib/attribution";

describe("ad conversion attribution payload", () => {
  test("includes visitor identity and UTM attribution in the server relay payload", () => {
    const payload = buildServerConversionPayload(
      {
        event: "lead",
        eventId: "lead_evt_1",
        source: "onboarding_complete",
        sessionId: "session_1",
        score: 84,
      },
      {
        sourceUrl: "https://www.myaiskilltutor.com/onboarding?utm_source=facebook",
        visitorId: "visitor_1",
        attribution: {
          first: {
            utmSource: "facebook",
            utmMedium: "paid_social",
            utmCampaign: "spring_launch",
            landingPath: "/",
          },
          last: {
            utmSource: "facebook",
            utmMedium: "paid_social",
            utmCampaign: "spring_launch",
            utmContent: "video_a",
            landingPath: "/onboarding",
          },
        },
      },
    );

    expect(payload.visitorId).toBe("visitor_1");
    expect(payload.sourceUrl).toBe("https://www.myaiskilltutor.com/onboarding?utm_source=facebook");
    expect(payload.utmSource).toBe("facebook");
    expect(payload.utmMedium).toBe("paid_social");
    expect(payload.utmCampaign).toBe("spring_launch");
    expect(payload.utmContent).toBe("video_a");
    expect(payload.landingPath).toBe("/onboarding");
    expect(payload.firstUtmSource).toBe("facebook");
  });

  test("inline attribution capture script executes in browser scope without ReferenceError and redacts map tokens", () => {
    const storage = new Map<string, string>();
    const doc = {
      referrer: "https://www.google.com/search?q=ai+portfolio",
      cookie: "",
    };
    const localStorageMock = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
    };
    const context = {
      URLSearchParams,
      Date,
      JSON,
      encodeURIComponent,
      decodeURIComponent,
      window: {
        location: {
          search: "?utm_source=google&utm_medium=organic&gclid=gclid_123",
          pathname: "/map/secret_token_987654321",
          protocol: "https:",
        },
        localStorage: localStorageMock,
      },
      document: doc,
      localStorage: localStorageMock,
    };

    expect(() => vm.runInNewContext(attributionCaptureScript, context)).not.toThrow();

    const stored = JSON.parse(storage.get(ATTRIBUTION_STORAGE_KEY) ?? "{}") as {
      first?: { utmSource?: string; gclid?: string; landingPath?: string; referrer?: string };
    };
    expect(stored.first?.utmSource).toBe("google");
    expect(stored.first?.gclid).toBe("gclid_123");
    expect(stored.first?.landingPath).toBe("/map/:token");
    expect(stored.first?.referrer).toBe("https://www.google.com/search?q=ai+portfolio");
    expect(doc.cookie).toContain(`${ATTRIBUTION_STORAGE_KEY}=`);
  });
});
