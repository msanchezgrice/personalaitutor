import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

class MockNextRequest extends Request {
  cookies = {
    get: vi.fn((_name: string) => undefined),
  };
}

vi.mock("next/server", () => ({
  NextRequest: MockNextRequest,
}), { virtual: true });

import { adTrackingAllowed } from "@/lib/ad-consent";
import {
  adSafeSourceUrl,
  trackAdCareerMapEmailSaved,
  trackAdCareerMapLead,
  trackAdCareerMapSignupClicked,
  trackAdCheckoutCompleted,
  trackAdLandingView,
  trackAdPrivatePageView,
} from "@/lib/ad-conversions";
import {
  deferPixelPageView,
  FB_PIXEL_PAGEVIEW_SNIPPET,
  isPrivatePixelPath,
  suppressPixelAutoPageViews,
  takeDeferredPixelPageView,
} from "@/lib/fb-pixel";
import { buildGoogleTagInitScript } from "@/lib/google-ads";
import { POST as conversionPost } from "../../apps/web/app/api/analytics/conversion/route";

/**
 * Career map funnel → ad platforms (2026-11-26). See
 * thoughts/shared/research/2026-11-26-ad-events.md for the event map.
 */

const TOKEN = "Tk9rS2Vfc2VjcmV0X3Rva2VuXzEyMw";
const MAP_URL = `https://www.myaiskilltutor.com/map/${TOKEN}?utm_source=facebook#share`;
const root = process.cwd();
const read = (file: string) => readFileSync(path.resolve(root, file), "utf8");

type Beacon = { url: string; body: Record<string, unknown> };

function installBrowser(href: string, options: { gpc?: boolean } = {}) {
  const fbq = Object.assign(vi.fn(), {} as { disablePushState?: boolean });
  const gtag = vi.fn();
  const beacons: Beacon[] = [];
  const blobs = new Map<object, string>();

  class FakeBlob {
    constructor(parts: string[]) {
      blobs.set(this, parts.join(""));
    }
  }

  const navigatorStub = {
    globalPrivacyControl: options.gpc ?? false,
    sendBeacon: vi.fn((url: string, blob: object) => {
      beacons.push({ url, body: JSON.parse(blobs.get(blob) ?? "{}") });
      return true;
    }),
  };

  const storage = new Map<string, string>();
  const storageStub = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
    removeItem: (key: string) => void storage.delete(key),
  };
  const url = new URL(href);

  vi.stubGlobal("Blob", FakeBlob);
  vi.stubGlobal("navigator", navigatorStub);
  vi.stubGlobal("window", {
    fbq,
    gtag,
    location: { href, pathname: url.pathname, search: url.search, origin: url.origin },
    localStorage: storageStub,
    sessionStorage: storageStub,
    crypto: { randomUUID: () => Math.random().toString(16).slice(2) },
    navigator: navigatorStub,
  });
  vi.stubGlobal("document", { cookie: "", referrer: "" });
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));

  const conversions = () => beacons.filter((b) => b.url === "/api/analytics/conversion").map((b) => b.body);
  return { fbq, gtag, beacons, conversions };
}

describe("career map ad events (browser)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.NEXT_PUBLIC_GOOGLE_ADS_ID = "AW-1";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    process.env = { ...originalEnv };
  });

  test("career map completed fires one Lead with the same event id on pixel and relay", () => {
    const { fbq, conversions } = installBrowser("https://www.myaiskilltutor.com/map?utm_source=facebook");

    const eventId = trackAdCareerMapLead({ source: "paste" });

    expect(eventId).toBeTruthy();
    const leads = fbq.mock.calls.filter((call) => call[1] === "Lead");
    expect(leads).toHaveLength(1);
    expect(leads[0]).toEqual(["track", "Lead", expect.objectContaining({ content_name: "career_map" }), { eventID: eventId }]);

    const relayed = conversions();
    expect(relayed).toHaveLength(1);
    expect(relayed[0]).toMatchObject({ event: "career_map_lead", eventId, sourceUrl: "https://www.myaiskilltutor.com/map?utm_source=facebook" });
  });

  test("the Lead is wired only into the /map input flow, never the result page", () => {
    const input = read("apps/web/components/career-map/career-map-input.tsx");
    const actions = read("apps/web/components/career-map/career-map-actions.tsx");
    const result = read("apps/web/components/career-map/career-map-result.tsx");
    const tokenPage = read("apps/web/app/map/[token]/page.tsx");

    // Exactly one call, in recordCareerMapCompleted, which the input flow calls
    // once in the POST-success branch right before the redirect.
    const completion = read("apps/web/components/career-map/completion-tracking.ts");
    expect(input).not.toMatch(/trackAdCareerMapLead\(/);
    expect(completion.match(/trackAdCareerMapLead\(/g)).toHaveLength(1);
    expect(input.match(/recordCareerMapCompleted\(/g)).toHaveLength(1);
    const successBranch = input.slice(input.indexOf("recordCareerMapCompleted({"), input.indexOf("router.push(data.mapPath"));
    expect(successBranch).toContain("recordCareerMapCompleted(");

    // Result page (reloads, visitors on a shared link) never fires a Lead.
    for (const source of [actions, result, tokenPage]) {
      expect(source).not.toMatch(/trackAdCareerMapLead|fbCareerMapLead|trackAdLead\b|"Lead"/);
    }
  });

  test("a visitor on a shared link (or a reload) sends no Lead, only a redacted PageView when the pixel skipped it", () => {
    const { fbq, gtag, conversions } = installBrowser(MAP_URL);

    // What useCareerMapPixelGuard does on mount, direct load without the
    // layout flag (layout snippet not deployed yet): nothing to Meta at all.
    const restore = suppressPixelAutoPageViews();
    expect(takeDeferredPixelPageView()).toBe(false);
    expect(conversions()).toHaveLength(0);
    restore();

    // With the layout snippet, the browser PageView was skipped: one server PageView.
    deferPixelPageView();
    if (takeDeferredPixelPageView()) trackAdPrivatePageView();
    expect(takeDeferredPixelPageView()).toBe(false);

    const relayed = conversions();
    expect(relayed.map((body) => body.event)).toEqual(["page_view"]);
    expect(fbq).not.toHaveBeenCalled();
    expect(gtag).not.toHaveBeenCalled();
  });

  test("email saved and sign-up click go through the relay only, with a redacted URL", () => {
    const { fbq, conversions } = installBrowser(MAP_URL);

    trackAdCareerMapEmailSaved({ emailed: true });
    trackAdCareerMapSignupClicked({ placement: "proof_plan" });

    expect(fbq).not.toHaveBeenCalled();
    const relayed = conversions();
    expect(relayed.map((body) => body.event)).toEqual(["career_map_email_saved", "career_map_signup_clicked"]);
    expect(relayed[1]).toMatchObject({ source: "proof_plan" });
    for (const body of relayed) {
      expect(body.sourceUrl).toBe("https://www.myaiskilltutor.com/map/:token?utm_source=facebook");
      expect(JSON.stringify(body)).not.toContain(TOKEN);
      expect(JSON.stringify(body)).not.toContain("@");
    }
  });

  test("landing page fires ViewContent landing_page on pixel and relay with one id", () => {
    const { fbq, conversions } = installBrowser("https://www.myaiskilltutor.com/?utm_source=facebook");
    const eventId = trackAdLandingView();
    expect(fbq).toHaveBeenCalledWith("track", "ViewContent", { content_name: "landing_page" }, { eventID: eventId });
    expect(conversions()).toEqual([expect.objectContaining({ event: "landing_view", eventId })]);
    expect(read("apps/web/components/home-page-tracking.tsx")).toContain("trackAdLandingView(");
  });

  test("Global Privacy Control suppresses every new ad-platform call", () => {
    const { fbq, gtag, conversions, beacons } = installBrowser("https://www.myaiskilltutor.com/map", { gpc: true });
    expect(adTrackingAllowed()).toBe(false);

    expect(trackAdLandingView()).toBeNull();
    expect(trackAdCareerMapLead()).toBeNull();
    expect(trackAdCareerMapEmailSaved()).toBeNull();
    expect(trackAdCareerMapSignupClicked({ placement: "header" })).toBeNull();
    expect(trackAdPrivatePageView()).toBeNull();

    expect(fbq).not.toHaveBeenCalled();
    expect(gtag).not.toHaveBeenCalled();
    expect(conversions()).toHaveLength(0);
    expect(beacons).toHaveLength(0);
  });

  test("adTrackingAllowed is true without GPC and on the server", () => {
    vi.stubGlobal("navigator", undefined);
    expect(adTrackingAllowed()).toBe(true);
    vi.stubGlobal("navigator", { globalPrivacyControl: false });
    expect(adTrackingAllowed()).toBe(true);
  });

  test("trial start (checkout completed) is StartTrial with no value on the pixel", () => {
    const { fbq, conversions } = installBrowser("https://www.myaiskilltutor.com/dashboard?billing=success");
    trackAdCheckoutCompleted({ sessionId: "cs_test_1" });
    expect(fbq).toHaveBeenCalledWith(
      "track",
      "StartTrial",
      { content_name: "monthly_subscription" },
      { eventID: "checkout_completed_cs_test_1" },
    );
    expect(fbq.mock.calls.some((call) => call[1] === "Subscribe")).toBe(false);
    expect(conversions()[0]).toMatchObject({ event: "checkout_completed", eventId: "checkout_completed_cs_test_1" });
  });
});

describe("map URLs never reach an ad platform", () => {
  test("adSafeSourceUrl redacts the token and drops the fragment", () => {
    expect(adSafeSourceUrl(MAP_URL)).toBe("https://www.myaiskilltutor.com/map/:token?utm_source=facebook");
    expect(adSafeSourceUrl("https://www.myaiskilltutor.com/map")).toBe("https://www.myaiskilltutor.com/map");
  });

  test("the pixel bootstrap snippet skips the automatic PageView on /map/{token} only", () => {
    expect(isPrivatePixelPath(`/map/${TOKEN}`)).toBe(true);
    expect(isPrivatePixelPath("/map")).toBe(false);
    expect(isPrivatePixelPath("/")).toBe(false);

    for (const [pathname, expectPageView] of [[`/map/${TOKEN}`, false], ["/map", true], ["/", true]] as const) {
      const fbq = Object.assign(vi.fn(), {} as { disablePushState?: boolean });
      const win: Record<string, unknown> = { location: { pathname, href: `https://x.test${pathname}` }, fbq };
      new Function("window", "fbq", FB_PIXEL_PAGEVIEW_SNIPPET)(win, fbq);
      expect(fbq.mock.calls.length > 0).toBe(expectPageView);
      expect(Boolean(win.__mastFbPageViewDeferred)).toBe(!expectPageView);
      // Always off: fbevents.js reads the flag once, when it loads.
      expect(fbq.disablePushState).toBe(true);
    }
  });

  test("in-app navigation sends a PageView for public paths and never for a map page", () => {
    const fbq = Object.assign(vi.fn(), {} as { disablePushState?: boolean });
    const location = { pathname: "/map", href: "https://x.test/map" };
    const go = (path: string) => {
      location.pathname = path.split("?")[0];
      location.href = `https://x.test${path}`;
    };
    const listeners: Record<string, () => void> = {};
    const history = {
      pushState: (_s: unknown, _t: string, path: string) => go(path),
      replaceState: (_s: unknown, _t: string, path: string) => go(path),
    };
    const win = {
      location,
      history,
      fbq,
      addEventListener: (name: string, fn: () => void) => {
        listeners[name] = fn;
      },
    };
    new Function("window", "fbq", FB_PIXEL_PAGEVIEW_SNIPPET)(win, fbq);
    expect(fbq.mock.calls).toEqual([["track", "PageView"]]);

    history.pushState(null, "", `/map/${TOKEN}`);
    history.replaceState(null, "", `/map/${TOKEN}?saved=1`);
    expect(fbq.mock.calls.length).toBe(1);

    history.pushState(null, "", "/sign-up?from=map");
    expect(fbq.mock.calls.length).toBe(2);
    history.replaceState(null, "", "/sign-up?from=map");
    expect(fbq.mock.calls.length).toBe(2);

    go(`/map/${TOKEN}`);
    listeners.popstate();
    expect(fbq.mock.calls.length).toBe(2);
    go("/");
    listeners.popstate();
    expect(fbq.mock.calls.length).toBe(3);
  });

  test("the Google tag bootstrap reports a redacted location and referrer on map pages", () => {
    process.env.NEXT_PUBLIC_GOOGLE_ADS_ID = "AW-1";
    const script = buildGoogleTagInitScript({ adsId: "AW-1" });
    const run = (href: string, referrer: string) => {
      const dataLayer: unknown[][] = [];
      new Function("window", "location", "document", "dataLayer", script.replace("window.dataLayer = window.dataLayer || [];", ""))(
        { dataLayer },
        { href },
        { referrer },
        dataLayer,
      );
      return dataLayer.map((args) => Array.from(args as unknown as ArrayLike<unknown>));
    };

    const onMap = run(MAP_URL, `https://www.myaiskilltutor.com/map/${TOKEN}`);
    expect(JSON.stringify(onMap)).not.toContain(TOKEN);
    const setCall = onMap.find((args) => args[0] === "set");
    expect(setCall?.[1]).toEqual({
      page_location: "https://www.myaiskilltutor.com/map/:token?utm_source=facebook",
      page_referrer: "https://www.myaiskilltutor.com/map/:token",
    });
    expect(onMap.findIndex((args) => args[0] === "set")).toBeLessThan(onMap.findIndex((args) => args[0] === "config"));

    const elsewhere = run("https://www.myaiskilltutor.com/", "https://www.facebook.com/");
    expect(elsewhere.some((args) => args[0] === "set")).toBe(false);
  });
});

describe("conversion relay maps the career map events", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
    process.env.META_PIXEL_ID = "123456";
    process.env.META_CONVERSIONS_ACCESS_TOKEN = "meta-token";
    delete process.env.GOOGLE_ADS_CUSTOMER_ID;
    delete process.env.LINKEDIN_CONVERSIONS_API_URL;
    delete process.env.X_CONVERSIONS_API_URL;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    process.env = { ...originalEnv };
  });

  async function relay(event: string, extra: Record<string, unknown> = {}) {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ events_received: 1 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await conversionPost(
      new MockNextRequest("http://localhost/api/analytics/conversion", {
        method: "POST",
        headers: { "content-type": "application/json", "user-agent": "vitest" },
        body: JSON.stringify({
          event,
          eventId: `${event}_evt_1`,
          sourceUrl: MAP_URL,
          landingPath: `/map/${TOKEN}`,
          ...extra,
        }),
      }) as never,
    );
    expect(response.status).toBe(200);
    const metaCall = fetchMock.mock.calls.find((call) => String(call[0]).startsWith("https://graph.facebook.com/"));
    expect(metaCall).toBeTruthy();
    const body = JSON.parse(String((metaCall as unknown as [string, RequestInit])[1].body));
    return body.data[0] as Record<string, unknown> & { custom_data: Record<string, unknown>; user_data: Record<string, unknown> };
  }

  test.each([
    ["career_map_lead", "Lead"],
    ["career_map_email_saved", "MapEmailSaved"],
    ["career_map_signup_clicked", "MapSignupClicked"],
    ["landing_view", "ViewContent"],
    ["content_view", "ViewContent"],
    ["page_view", "PageView"],
    ["checkout_completed", "StartTrial"],
    ["lead", "Lead"],
  ])("%s → Meta %s with the shared event id and no token", async (event, metaName) => {
    const sent = await relay(event);
    expect(sent.event_name).toBe(metaName);
    expect(sent.event_id).toBe(`${event}_evt_1`);
    expect(sent.event_source_url).toBe("https://www.myaiskilltutor.com/map/:token?utm_source=facebook");
    expect(sent.custom_data.landing_path).toBe("/map/:token");
    expect(JSON.stringify(sent)).not.toContain(TOKEN);
    expect(sent.user_data.em).toBeUndefined();
  });

  test("unknown event names are still rejected", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const response = await conversionPost(
      new MockNextRequest("http://localhost/api/analytics/conversion", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ event: "career_map_text", sourceUrl: MAP_URL }),
      }) as never,
    );
    expect(response.status).toBe(400);
  });
});
