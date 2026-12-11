import vm from "node:vm";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

/**
 * Funnel and tracking for the 2026-12b ads (brief section C): ad ids captured
 * and carried, the CAPI relay's fbc fallback, the QA flag and the proxy's
 * landing cookies.
 */

class MockNextRequest extends Request {
  cookieJar: Record<string, string>;
  cookies: { get: (name: string) => { value: string } | undefined };
  constructor(input: string, init?: RequestInit & { cookieJar?: Record<string, string> }) {
    super(input, init);
    this.cookieJar = init?.cookieJar ?? {};
    this.cookies = { get: (name: string) => (name in this.cookieJar ? { value: this.cookieJar[name] } : undefined) };
  }
}

vi.mock("next/server", () => ({ NextRequest: MockNextRequest }), { virtual: true });

import {
  ATTRIBUTION_STORAGE_KEY,
  attributionCaptureScript,
  extractAttributionFromRequest,
  sanitizeAttribution,
  serverEventAttributionProps,
} from "@/lib/attribution";
import { buildServerConversionPayload } from "@/lib/ad-conversions";
import { metaFbcFromFbclid, proxyCookiesFor, trafficTypeFromCookieHeader, trafficTypeFromRequest } from "@/lib/traffic-type";
import { POST as conversionPost } from "../../apps/web/app/api/analytics/conversion/route";

const AD_QUERY =
  "utm_source=facebook&utm_medium=paid_social&utm_campaign=career_map_2026_12&utm_content=map-route-store-ops&utm_id=120200001&utm_term=120200002&ad_id=120200003&fbclid=IwZXh0bgNhZW0BMABhZGlk";

describe("ad ids are captured", () => {
  test("sanitizeAttribution keeps utm_id and ad_id, and they count as a signal", () => {
    expect(sanitizeAttribution({ utmId: " 120200001 ", adId: "120200003" })).toEqual({ utmId: "120200001", adId: "120200003" });
  });

  test("server-side extraction reads utm_id and ad_id from the landing URL", () => {
    const req = new MockNextRequest(`https://www.myaiskilltutor.com/lp/map-store-ops?${AD_QUERY}`);
    const envelope = extractAttributionFromRequest(req as never);
    expect(envelope?.last).toMatchObject({ utmContent: "map-route-store-ops", utmId: "120200001", adId: "120200003", utmTerm: "120200002" });
  });

  test("the inline capture script stores utm_id and ad_id", () => {
    const store = new Map<string, string>();
    const context = {
      window: {
        location: { search: `?${AD_QUERY}`, pathname: "/lp/map-store-ops", protocol: "https:", host: "www.myaiskilltutor.com" },
        localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
      },
      document: { cookie: "", referrer: "" },
      URLSearchParams,
      JSON,
      Object,
      Boolean,
      String,
      RegExp,
      Date,
      encodeURIComponent,
      decodeURIComponent,
    };
    vm.runInNewContext(attributionCaptureScript, context);
    const saved = JSON.parse(store.get(ATTRIBUTION_STORAGE_KEY) ?? "{}");
    expect(saved.last).toMatchObject({ utmId: "120200001", adId: "120200003", utmContent: "map-route-store-ops" });
  });

  test("server events get the ad ids and whether a click id was present, not the click id", () => {
    const props = serverEventAttributionProps({ last: { utmContent: "count-ops-manager", adId: "9", utmId: "8", fbclid: "abc" } });
    expect(props).toMatchObject({ utm_content: "count-ops-manager", ad_id: "9", utm_id: "8", fbclid_present: true });
    expect(JSON.stringify(props)).not.toContain("abc");
  });

  test("the conversion payload carries ad ids and the stored fbclid", () => {
    const payload = buildServerConversionPayload(
      { event: "lead" },
      {
        sourceUrl: "https://www.myaiskilltutor.com/map",
        visitorId: "v1",
        attribution: { last: { adId: "120200003", utmId: "120200001", fbclid: "IwAbc", capturedAt: "2026-12-10T12:00:00.000Z" } },
      },
    );
    expect(payload).toMatchObject({ adId: "120200003", utmId: "120200001", fbclid: "IwAbc", fbclidCapturedAt: "2026-12-10T12:00:00.000Z" });
  });
});

describe("CAPI relay", () => {
  const originalEnv = { ...process.env };
  beforeEach(() => {
    process.env = { ...originalEnv, META_PIXEL_ID: "pixel_test", META_CONVERSIONS_ACCESS_TOKEN: "token_test" };
  });
  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
  });

  async function relay(body: Record<string, unknown>, cookieJar: Record<string, string> = {}) {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await conversionPost(
      new MockNextRequest("http://localhost/api/analytics/conversion", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ event: "lead", sourceUrl: "https://www.myaiskilltutor.com/map", ...body }),
        cookieJar,
      }) as never,
    );
    const metaCall = fetchMock.mock.calls.find(([url]) => String(url).includes("graph.facebook.com"));
    return { res, fetchMock, metaBody: metaCall ? JSON.parse(String(metaCall[1]?.body)) : null };
  }

  test("falls back to fbc built from the stored fbclid when _fbc is missing", async () => {
    const { metaBody } = await relay({ fbclid: "IwAbc", fbclidCapturedAt: "2026-12-10T12:00:00.000Z", adId: "120200003", utmId: "120200001" });
    expect(metaBody.data[0].user_data.fbc).toBe(`fb.1.${Date.parse("2026-12-10T12:00:00.000Z")}.IwAbc`);
    expect(metaBody.data[0].custom_data).toMatchObject({ ad_id: "120200003", utm_id: "120200001" });
  });

  test("prefers the pixel's _fbc cookie", async () => {
    const { metaBody } = await relay({ fbclid: "IwAbc" }, { _fbc: "fb.1.1765368000000.fromcookie" });
    expect(metaBody.data[0].user_data.fbc).toBe("fb.1.1765368000000.fromcookie");
  });

  test("QA traffic is never relayed", async () => {
    const { res, fetchMock } = await relay({ fbclid: "IwAbc" }, { pb_traffic_type: "qa" });
    const json = await res.json();
    expect(json.data?.skipped ?? json.skipped).toBe("QA_TRAFFIC");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("QA flag and landing cookies", () => {
  test("reads the QA cookie from a header or the cookies API", () => {
    expect(trafficTypeFromCookieHeader("a=1; pb_traffic_type=qa")).toBe("qa");
    expect(trafficTypeFromCookieHeader("pb_traffic_type=real")).toBeNull();
    expect(trafficTypeFromRequest({ cookies: { get: () => ({ value: "qa" }) } })).toBe("qa");
    expect(trafficTypeFromRequest({ headers: { get: () => null } })).toBeNull();
  });

  test("?pb_traffic_type=qa sets the flag; =off clears it only when present", () => {
    expect(proxyCookiesFor({ searchParams: new URLSearchParams("pb_traffic_type=qa"), cookieHeader: null })).toEqual([
      { name: "pb_traffic_type", value: "qa", maxAge: 604800 },
    ]);
    expect(proxyCookiesFor({ searchParams: new URLSearchParams("pb_traffic_type=off"), cookieHeader: "pb_traffic_type=qa" })).toEqual([
      { name: "pb_traffic_type", value: "", maxAge: 0 },
    ]);
    expect(proxyCookiesFor({ searchParams: new URLSearchParams("pb_traffic_type=off"), cookieHeader: null })).toEqual([]);
  });

  test("?fbclid= sets _fbc only when the pixel has not", () => {
    expect(proxyCookiesFor({ searchParams: new URLSearchParams("fbclid=IwAbc"), cookieHeader: null, nowMs: 1765368000000 })).toEqual([
      { name: "_fbc", value: "fb.1.1765368000000.IwAbc", maxAge: 7776000 },
    ]);
    expect(proxyCookiesFor({ searchParams: new URLSearchParams("fbclid=IwAbc"), cookieHeader: "_fbc=fb.1.1.old" })).toEqual([]);
    expect(proxyCookiesFor({ searchParams: new URLSearchParams("fbclid=bad%20value;x"), cookieHeader: null })).toEqual([]);
    // A visitor who sends Global Privacy Control gets no ad click cookie; the QA flag is unaffected.
    expect(proxyCookiesFor({ searchParams: new URLSearchParams("fbclid=IwAbc"), cookieHeader: null, gpc: true })).toEqual([]);
    expect(proxyCookiesFor({ searchParams: new URLSearchParams("fbclid=IwAbc&pb_traffic_type=qa"), cookieHeader: null, gpc: true }).map((c) => c.name)).toEqual(["pb_traffic_type"]);
    expect(proxyCookiesFor({ searchParams: new URLSearchParams("utm_source=facebook"), cookieHeader: null })).toEqual([]);
  });

  test("metaFbcFromFbclid passes an existing fbc through", () => {
    expect(metaFbcFromFbclid("fb.1.1765368000000.abc", 1)).toBe("fb.1.1765368000000.abc");
    expect(metaFbcFromFbclid("fb.1.5.abc", 1)).toBeNull();
    expect(metaFbcFromFbclid("", 1)).toBeNull();
  });
});
