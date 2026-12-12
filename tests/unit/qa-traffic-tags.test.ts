import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { afterEach, describe, expect, test, vi } from "vitest";
import { adTagsAllowed, guardAdTagScript, isQaTrafficRequest, QA_REQUEST_HEADER } from "@/lib/privacy-signals";
import { adTrackingAllowed } from "@/lib/ad-consent";
import { browserTrafficType, qaRequestHeaderValue } from "@/lib/traffic-type";
import { buildAnalyticsEventProps } from "@/lib/analytics";

/** QA traffic (?pb_traffic_type=qa, then the cookie) loads no ad tags and stamps client events. */

function runGuarded(script: string, env: { cookie?: string; search?: string; gpc?: boolean }) {
  const ran: string[] = [];
  const context = vm.createContext({
    navigator: env.gpc === undefined ? {} : { globalPrivacyControl: env.gpc },
    document: { cookie: env.cookie ?? "" },
    location: { search: env.search ?? "" },
    mark: (value: string) => ran.push(value),
  });
  vm.runInContext(script, context);
  return ran;
}

function stubBrowser(env: { cookie?: string; search?: string }) {
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("document", { cookie: env.cookie ?? "" });
  vi.stubGlobal("window", { location: { search: env.search ?? "", pathname: "/lp/x", href: `https://www.myaiskilltutor.com/lp/x${env.search ?? ""}` }, localStorage: { getItem: () => null, setItem: () => undefined } });
  vi.stubGlobal("location", { search: env.search ?? "" });
}

afterEach(() => vi.unstubAllGlobals());

describe("server: no ad tags for QA requests", () => {
  test("the proxy header (first hit) or the QA cookie turns the tags off; normal visitors keep them", () => {
    expect(adTagsAllowed(new Headers())).toBe(true);
    expect(adTagsAllowed(new Headers({ cookie: "a=1; other=qa" }))).toBe(true);
    expect(adTagsAllowed(new Headers({ [QA_REQUEST_HEADER]: "qa" }))).toBe(false);
    expect(adTagsAllowed(new Headers({ cookie: "a=1; pb_traffic_type=qa" }))).toBe(false);
    // ?pb_traffic_type=off on the same hit wins over a stale cookie.
    expect(isQaTrafficRequest(new Headers({ [QA_REQUEST_HEADER]: "off", cookie: "pb_traffic_type=qa" }))).toBe(false);
    expect(adTagsAllowed(new Headers({ "sec-gpc": "1" }))).toBe(false);
  });

  test("the proxy forwards the flag from the URL", () => {
    expect(qaRequestHeaderValue(new URLSearchParams("pb_traffic_type=qa"))).toBe("qa");
    expect(qaRequestHeaderValue(new URLSearchParams("pb_traffic_type=OFF"))).toBe("off");
    expect(qaRequestHeaderValue(new URLSearchParams("utm_source=facebook"))).toBeNull();
    const proxy = readFileSync(path.resolve(process.cwd(), "apps/web/proxy.ts"), "utf8");
    expect(proxy).toContain("requestHeaders.delete(QA_REQUEST_HEADER)");
    expect(proxy).toContain("qaRequestHeaderValue(req.nextUrl.searchParams)");
  });
});

describe("browser: guarded tags and ad events", () => {
  test("a guarded tag does nothing with the QA cookie or on the first ?pb_traffic_type=qa hit", () => {
    const guarded = guardAdTagScript("mark('loaded');");
    expect(runGuarded(guarded, {})).toEqual(["loaded"]);
    expect(runGuarded(guarded, { cookie: "x=1", search: "?utm_source=facebook" })).toEqual(["loaded"]);
    expect(runGuarded(guarded, { cookie: "x=1; pb_traffic_type=qa" })).toEqual([]);
    expect(runGuarded(guarded, { search: "?utm_source=facebook&pb_traffic_type=qa" })).toEqual([]);
    expect(runGuarded(guarded, { gpc: true })).toEqual([]);
  });

  test("adTrackingAllowed is false for QA browsers only", () => {
    stubBrowser({});
    expect(adTrackingAllowed()).toBe(true);
    stubBrowser({ cookie: "pb_traffic_type=qa" });
    expect(adTrackingAllowed()).toBe(false);
    stubBrowser({ search: "?pb_traffic_type=qa" });
    expect(adTrackingAllowed()).toBe(false);
  });

  test("client events are stamped traffic_type qa for QA browsers only", () => {
    stubBrowser({ cookie: "pb_traffic_type=qa" });
    expect(browserTrafficType()).toBe("qa");
    expect(buildAnalyticsEventProps({ funnel: "x" })).toMatchObject({ traffic_type: "qa" });
    stubBrowser({});
    expect(browserTrafficType()).toBeNull();
    expect(buildAnalyticsEventProps({ funnel: "x" })).not.toHaveProperty("traffic_type");
  });

  test("the PostHog init registers traffic_type for QA browsers so autocaptured events carry it", () => {
    const layout = readFileSync(path.resolve(process.cwd(), "apps/web/app/layout.tsx"), "utf8");
    expect(layout).toContain('buildPosthogInitScript(posthogProjectApiKey, posthogHost)');
    const init = readFileSync(path.resolve(process.cwd(), "apps/web/lib/posthog-init.ts"), "utf8");
    expect(init).toContain('register({traffic_type:"qa"})');
  });
});
