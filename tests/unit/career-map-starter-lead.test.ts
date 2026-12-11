import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, test, vi } from "vitest";
import React, { createElement } from "react";

(globalThis as { React?: typeof React }).React = React;
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";

const captureAnalyticsEvent = vi.fn();
const trackAdCareerMapLead = vi.fn((_input?: { source?: string }) => "lead_evt_1");

vi.mock("@/lib/analytics", () => ({
  captureAnalyticsEvent: (...args: unknown[]) => captureAnalyticsEvent(...args),
  getOrCreateFunnelVisitorId: vi.fn(() => "visitor_test"),
}));
vi.mock("@/lib/ad-conversions", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ad-conversions")>();
  return { ...actual, trackAdCareerMapLead: (input?: { source?: string }) => trackAdCareerMapLead(input) };
});
vi.mock("../../apps/web/node_modules/next/navigation.js", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/auth", () => ({ getAuthSeed: vi.fn(async () => null) }));

import { CAREER_MAP_STARTER_CHIPS, isUnchangedStarterText } from "@aitutor/shared";
import { recordCareerMapCompleted } from "@/components/career-map/completion-tracking";
import { prefillStarterChip } from "@/components/career-map/input-helpers";
import { AD_LANDINGS, adLandingCareerMapHref, adLandingMapPlaceholder, getAdLandingById } from "@/lib/ad-landings";

const root = path.resolve(__dirname, "../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const OPS = CAREER_MAP_STARTER_CHIPS.find((chip) => chip.id === "ops-logistics")!;

/**
 * 2026-12-11: a map made from untouched starter-chip sample text is not an ad
 * lead, and ad landing pages no longer pre-fill the sample text on /map.
 */
describe("unchanged starter text", () => {
  test("every chip prompt counts as unchanged, whitespace and case aside", () => {
    for (const chip of CAREER_MAP_STARTER_CHIPS) {
      expect(isUnchangedStarterText(chip.prompt)).toBe(true);
      expect(isUnchangedStarterText(`  ${chip.prompt.replace(/ /g, "  \n").toUpperCase()}\n`)).toBe(true);
    }
  });

  test("edited, extended, own or empty text does not", () => {
    expect(isUnchangedStarterText(OPS.prompt.replace("Excel", "Google Sheets"))).toBe(false);
    expect(isUnchangedStarterText(`Store manager for 8 years at a grocery chain.\n${OPS.prompt}`)).toBe(false);
    expect(isUnchangedStarterText("Store manager for 8 years: schedules, inventory, hiring and a team of 40.")).toBe(false);
    expect(isUnchangedStarterText("   ")).toBe(false);
  });
});

describe("the ad Lead after a map is made", () => {
  beforeEach(() => {
    captureAnalyticsEvent.mockClear();
    trackAdCareerMapLead.mockClear();
  });

  const base = { source: "paste", chars: 120, seconds: 14, titleId: "operations-manager", fit: "strong" };

  test("edited sample text: completed is captured and the Lead is sent", () => {
    const result = recordCareerMapCompleted({ ...base, text: `${OPS.prompt} I also ran a 40-person store.` });
    expect(result).toEqual({ starterUnchanged: false, leadEventId: "lead_evt_1" });
    expect(trackAdCareerMapLead).toHaveBeenCalledTimes(1);
    expect(trackAdCareerMapLead).toHaveBeenCalledWith({ source: "paste" });
    expect(captureAnalyticsEvent).toHaveBeenCalledWith("career_map_completed", expect.objectContaining({ starter_unchanged: false, title_id: "operations-manager" }));
  });

  test("untouched sample text: completed is captured with the flag, no Lead", () => {
    const result = recordCareerMapCompleted({ ...base, text: OPS.prompt });
    expect(result).toEqual({ starterUnchanged: true, leadEventId: null });
    expect(trackAdCareerMapLead).not.toHaveBeenCalled();
    expect(captureAnalyticsEvent).toHaveBeenCalledTimes(1);
    expect(captureAnalyticsEvent).toHaveBeenCalledWith("career_map_completed", expect.objectContaining({ starter_unchanged: true, source: "paste", chars: 120 }));
  });

  test("normal flow (own résumé, no chip): unchanged behaviour, one Lead", () => {
    const result = recordCareerMapCompleted({ ...base, source: "upload", text: "Jane Doe\nStore Manager, 2015-2025\n- Ran a store with 40 staff" });
    expect(result.starterUnchanged).toBe(false);
    expect(trackAdCareerMapLead).toHaveBeenCalledTimes(1);
    expect(trackAdCareerMapLead).toHaveBeenCalledWith({ source: "upload" });
  });

  test("career_map_started and the server's career_map_created carry starter_unchanged", () => {
    const input = read("apps/web/components/career-map/career-map-input.tsx");
    const started = input.slice(input.indexOf('captureAnalyticsEvent("career_map_started"'), input.indexOf('fetch("/api/career-map",'));
    expect(started).toContain("starter_unchanged: isUnchangedStarterText(trimmedInput)");
    const route = read("apps/web/app/api/career-map/route.ts");
    const created = route.slice(route.indexOf('event: "career_map_created"'));
    expect(created.slice(0, 1200)).toContain("starter_unchanged: isUnchangedStarterText(inputTextForGeneration)");
  });
});

describe("/map from an ad landing page", () => {
  test("from=lp never pre-fills the chip's sample text; other links still do", () => {
    expect(prefillStarterChip({ chip: "ops-logistics", from: "lp" })).toBeNull();
    expect(prefillStarterChip({ chip: "ops-logistics", from: null })?.id).toBe("ops-logistics");
    expect(prefillStarterChip({ chip: "ops-logistics", from: null, startWithUpload: true })).toBeNull();
    expect(prefillStarterChip({ chip: null, from: null })).toBeNull();
  });

  test("every map-CTA landing page gets a fitting placeholder that is not sample text", () => {
    const mapPages = AD_LANDINGS.filter((landing) => landing.template === "career_map" && landing.primaryCta === "map");
    expect(mapPages.length).toBeGreaterThan(0);
    for (const landing of mapPages) {
      const placeholder = adLandingMapPlaceholder(landing);
      expect(placeholder).toMatch(/^Paste your résumé, or describe /);
      expect(isUnchangedStarterText(placeholder)).toBe(false);
      expect(getAdLandingById(landing.id)).toBe(landing);
    }
    expect(adLandingMapPlaceholder(getAdLandingById("map-route-store-ops"))).toBe("Paste your résumé, or describe your store work in a line or two.");
    expect(adLandingMapPlaceholder(null)).toBe("Paste your résumé, or describe your last job in a line or two.");
  });

  test("the store-ops page's /map link renders an empty box with its placeholder and the chips", async () => {
    const landing = getAdLandingById("map-route-store-ops")!;
    const href = new URL(adLandingCareerMapHref(landing), "https://example.test");
    const { default: Page } = await import("../../apps/web/app/map/page");
    const element = await Page({ searchParams: Promise.resolve(Object.fromEntries(href.searchParams)) });
    const html = renderToStaticMarkup(createElement(() => element));
    expect(html).toContain('placeholder="Paste your résumé, or describe your store work in a line or two."');
    expect(html).toContain('data-testid="career-map-starter-chips"');
    expect(html).toContain("Operations / Logistics");
    expect(html).not.toContain(OPS.prompt);
    expect(html).toMatch(/<textarea[^>]*data-testid="career-map-text"[^>]*><\/textarea>/);
  });

  test("without from=lp the paste placeholder is the usual one", async () => {
    const { default: Page } = await import("../../apps/web/app/map/page");
    const element = await Page({ searchParams: Promise.resolve({ lp: "map-route-store-ops" }) });
    const html = renderToStaticMarkup(createElement(() => element));
    expect(html).toContain("Paste your résumé or LinkedIn summary — or type 1–2 lines about your work.");
  });
});
