import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { buildPosthogInitScript } from "@/lib/posthog-init";
import { describe, expect, test, vi } from "vitest";

vi.mock("next/server", () => ({ NextRequest: Request }), { virtual: true });

import {
  adTagsAllowed,
  buildAsyncScriptLoader,
  guardAdTagScript,
  hasGpcSignal,
} from "@/lib/privacy-signals";
import { POST as conversionPost } from "../../apps/web/app/api/analytics/conversion/route";

function runGuarded(script: string, gpc: boolean | undefined) {
  const ran: string[] = [];
  const context = vm.createContext({
    navigator: gpc === undefined ? {} : { globalPrivacyControl: gpc },
    mark: (value: string) => ran.push(value),
  });
  vm.runInContext(script, context);
  return ran;
}

describe("Global Privacy Control signal", () => {
  test("reads Sec-GPC: 1 and nothing else", () => {
    expect(hasGpcSignal(new Headers({ "sec-gpc": "1" }))).toBe(true);
    expect(hasGpcSignal(new Headers({ "Sec-GPC": " 1 " }))).toBe(true);
    expect(hasGpcSignal(new Headers({ "sec-gpc": "0" }))).toBe(false);
    expect(hasGpcSignal(new Headers())).toBe(false);
    expect(hasGpcSignal(null)).toBe(false);
    expect(hasGpcSignal({ get: () => { throw new Error("boom"); } })).toBe(false);
    expect(adTagsAllowed(new Headers({ "sec-gpc": "1" }))).toBe(false);
    expect(adTagsAllowed(new Headers())).toBe(true);
  });

  test("a guarded tag runs without GPC and does nothing with it", () => {
    const guarded = guardAdTagScript("mark('loaded');");
    expect(runGuarded(guarded, undefined)).toEqual(["loaded"]);
    expect(runGuarded(guarded, false)).toEqual(["loaded"]);
    expect(runGuarded(guarded, true)).toEqual([]);
    expect(guardAdTagScript("")).toBe("");
    expect(guardAdTagScript("   ")).toBe("");
  });

  test("the async loader inserts one script with the given src", () => {
    const inserted: Array<{ src: string; async: boolean }> = [];
    const first = { parentNode: { insertBefore: (node: { src: string; async: boolean }) => inserted.push(node) } };
    const context = vm.createContext({
      navigator: {},
      document: {
        createElement: () => ({ src: "", async: false }),
        getElementsByTagName: () => [first],
        head: { appendChild: () => undefined },
      },
    });
    vm.runInContext(guardAdTagScript(buildAsyncScriptLoader("https://www.googletagmanager.com/gtag/js?id=GT-1")), context);
    expect(inserted).toEqual([{ src: "https://www.googletagmanager.com/gtag/js?id=GT-1", async: true }]);
    expect(buildAsyncScriptLoader("")).toBe("");
  });

  test("the layout gates every ad tag on the request header and the browser check", () => {
    const layout = readFileSync(path.resolve(process.cwd(), "apps/web/app/layout.tsx"), "utf8");
    expect(layout).toContain('from "@/lib/privacy-signals"');
    expect(layout).toContain("const showAdTags = adTagsAllowed(requestHeaders);");
    for (const id of ["fb-pixel", "google-ads-tag", "linkedin-insight", "x-pixel"]) {
      const index = layout.indexOf(`id="${id}"`);
      expect(index, id).toBeGreaterThan(-1);
      expect(layout.slice(Math.max(0, index - 120), index), id).toContain("showAdTags &&");
    }
    expect(layout).toContain("guardAdTagScript(buildFbPixelScript(");
    expect(layout).toContain("guardAdTagScript(buildLinkedInInsightScript(");
    expect(layout).toContain("guardAdTagScript(buildXPixelScript(");
    expect(layout).toMatch(/guardAdTagScript\(\s*\(googleTagLoaderId/);
    // The gtag.js loader is no longer a bare <script src>, which the browser guard could not stop.
    expect(layout).not.toMatch(/<script async src=\{`https:\/\/www\.googletagmanager\.com/);
    // First-party analytics are not gated.
    expect(layout).toMatch(/\{posthogInitScript \? \(/);
  });

  test("the conversion relay forwards nothing for a GPC request", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const req = new Request("https://www.myaiskilltutor.com/api/analytics/conversion", {
      method: "POST",
      headers: { "content-type": "application/json", "sec-gpc": "1" },
      body: JSON.stringify({ event: "lead", sourceUrl: "https://www.myaiskilltutor.com/map" }),
    });
    const res = await conversionPost(req as never);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ ok: true, event: "lead", relays: [], skipped: "GLOBAL_PRIVACY_CONTROL" });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});

test.each([
  ["pb_traffic_type=qa", "", true],
  ["", "?pb_traffic_type=qa", true],
  ["", "", false],
] as const)("before the library loads, queue only actual QA traffic (%s %s)", (cookie, search, qa) => {
  const window: { posthog?: unknown[] } = {};
  const document = {
    cookie,
    createElement: () => ({}),
    getElementsByTagName: () => [{ parentNode: { insertBefore: () => undefined } }],
  };
  vm.runInNewContext(buildPosthogInitScript("test-key", "https://example.com"), { window, document, location: { search } });
  const queue = Array.from(window.posthog ?? []);
  expect(queue).toEqual(qa ? [["register", {traffic_type: "qa"}]] : []);
});
