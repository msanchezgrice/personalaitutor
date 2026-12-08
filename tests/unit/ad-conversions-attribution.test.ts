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

  test("preserves last-touch Meta UTMs and fbclid across internal navigation and external redirects without UTMs", () => {
    const storage = new Map<string, string>();
    const localStorageMock = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
    };

    const runStep = (search: string, pathname: string, referrer: string) => {
      const doc = { referrer, cookie: "" };
      const context = {
        URLSearchParams,
        Date,
        JSON,
        encodeURIComponent,
        decodeURIComponent,
        window: {
          location: { search, pathname, protocol: "https:", host: "www.myaiskilltutor.com" },
          localStorage: localStorageMock,
        },
        document: doc,
        localStorage: localStorageMock,
      };
      vm.runInNewContext(attributionCaptureScript, context);
      return JSON.parse(storage.get(ATTRIBUTION_STORAGE_KEY) ?? "{}") as {
        first?: Record<string, string>;
        last?: Record<string, string>;
      };
    };

    // Step 1: Land from Meta Paid Social ad
    const afterLanding = runStep(
      "?utm_source=meta&utm_medium=paid_social&utm_campaign=train_own_model&utm_content=ad1&fbclid=fbclid_abc",
      "/",
      "https://l.facebook.com/",
    );
    expect(afterLanding.last?.utmSource).toBe("meta");
    expect(afterLanding.last?.utmCampaign).toBe("train_own_model");
    expect(afterLanding.last?.fbclid).toBe("fbclid_abc");

    // Step 2: Internal navigation / -> /map?from=home must NOT wipe UTMs or fbclid
    const afterMapNav = runStep("?from=home", "/map", "https://www.myaiskilltutor.com/");
    expect(afterMapNav.last?.utmSource).toBe("meta");
    expect(afterMapNav.last?.utmMedium).toBe("paid_social");
    expect(afterMapNav.last?.utmCampaign).toBe("train_own_model");
    expect(afterMapNav.last?.utmContent).toBe("ad1");
    expect(afterMapNav.last?.fbclid).toBe("fbclid_abc");
    expect(afterMapNav.last?.landingPath).toBe("/");

    // Step 3: Return from Stripe/Clerk redirect without UTMs must NOT wipe Meta attribution
    const afterStripeReturn = runStep("?billing=success", "/dashboard", "https://checkout.stripe.com/");
    expect(afterStripeReturn.last?.utmSource).toBe("meta");
    expect(afterStripeReturn.last?.utmCampaign).toBe("train_own_model");
    expect(afterStripeReturn.first?.utmSource).toBe("meta");

    // Step 4: Partial-signal hop carrying only fbclid keeps existing UTMs on last touch
    const afterFbclidOnly = runStep("?fbclid=fbclid_newer", "/map", "https://www.myaiskilltutor.com/");
    expect(afterFbclidOnly.last?.utmSource).toBe("meta");
    expect(afterFbclidOnly.last?.utmCampaign).toBe("train_own_model");
    expect(afterFbclidOnly.last?.fbclid).toBe("fbclid_newer");
  });
});
