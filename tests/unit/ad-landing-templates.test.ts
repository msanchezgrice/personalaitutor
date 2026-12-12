import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import React from "react";
// eslint-disable-next-line import/no-relative-packages -- matches existing test convention
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { applyTitleCountOverlay, clearTitleCountOverlay, getTitleCount, HEADLINE_MIN_POSTINGS, POSTED_AS_MIN_POSTINGS } from "@aitutor/shared";

/**
 * Message-matched pages for the 2026-12 career-map ad set (brief B.1/B.2):
 * one /lp/{slug} per ad, noindexed, out of the sitemap, CTA straight to the
 * matching first step with the ad's utm/ad parameters carried forward, every
 * count read from the snapshot at render time with its check date.
 */

vi.stubGlobal("React", React);
const mocks = vi.hoisted(() => ({ getAuthSeed: vi.fn(async () => null as { userId: string } | null) }));
vi.mock("@/lib/auth", () => ({ getAuthSeed: mocks.getAuthSeed }));

import AdLandingPage, { generateMetadata } from "@/app/lp/[slug]/page";
import sitemap from "@/app/sitemap";
import {
  AD_LANDINGS,
  adLandingCareerMapHref,
  adLandingCountedTitles,
  adLandingCountsOk,
  getAdLanding,
  withCarriedQuery,
} from "@/lib/ad-landings";

const AD_QUERY = {
  utm_source: "facebook",
  utm_medium: "paid_social",
  utm_campaign: "career_map_2026_12",
  utm_content: "",
  utm_id: "120200000000001",
  utm_term: "120200000000002",
  ad_id: "120200000000003",
  fbclid: "IwZXh0bgNhZW0BMABtest",
};

const NEW_PAGES = [
  { id: "map-route-store-ops", slug: "map-store-ops", template: "career_map", cta: "/map?from=lp&lp=map-route-store-ops&chip=ops-logistics", h1: "Ran the store? See what employers call that work." },
  { id: "map-route-csr-csm", slug: "map-customer-success", template: "career_map", cta: "/map?from=lp&lp=map-route-csr-csm&chip=sales-cs", h1: "Years on the phones? Your work has a posted title." },
  { id: "count-ops-manager", slug: "count-operations-manager", template: "career_map", cta: "/map?from=lp&lp=count-ops-manager&chip=ops-logistics", h1: "Operations Manager: about 8,290 US postings in the last 30 days." },
  { id: "privacy-title-stays-yours", slug: "title-stays-yours", template: "career_map", cta: "/map?from=lp&lp=privacy-title-stays-yours", h1: "Your public page shows your new title. How you got there stays yours." },
  { id: "offer-career-switch-99", slug: "career-switch-99", template: "offer", cta: "/sign-up?redirect_url=%2Fdashboard%3Freturn_to%3D%252Fdashboard%252Fproof%26billing_resume%3D1&from=pricing", h1: "$99 once. 90 days to build proof a hiring manager can open." },
  { id: "voice-model-try-my-model", slug: "voice-model", template: "offer", cta: "/sign-up?redirect_url=%2Fdashboard%3Freturn_to%3D%252Fdashboard%252Fproof%26billing_resume%3D1&from=pricing", h1: "A model that writes like you, on your own public page." },
  { id: "ask-your-ai-connector", slug: "ask-your-ai", template: "career_map", cta: "/mcp", h1: "Ask your AI what your job is called now." },
] as const;

function decode(html: string) {
  return html.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;/g, "'");
}

async function render(slug: string, query: Record<string, string> = {}) {
  const element = await AdLandingPage({ params: Promise.resolve({ slug }), searchParams: Promise.resolve(query) });
  return decode(renderToStaticMarkup(element));
}

function heroCtaHref(html: string) {
  const match = /<a href="([^"]+)"[^>]*data-testid="cta-lp-hero"/.exec(html);
  expect(match, "hero CTA").toBeTruthy();
  return match![1];
}

beforeEach(() => {
  mocks.getAuthSeed.mockResolvedValue(null);
  clearTitleCountOverlay();
});
afterEach(() => clearTitleCountOverlay());

describe("new ad landing entries", () => {
  test.each(NEW_PAGES)("$id: entry, template and Model Lab pages untouched", ({ id, slug, template }) => {
    const landing = getAdLanding(slug);
    expect(landing?.id).toBe(id);
    expect(landing?.template).toBe(template);
  });

  test.each(AD_LANDINGS)("$slug has a clear action, product example and fast-loading branded artwork", async ({ slug }) => {
    const html = await render(slug);
    expect(html).toContain('data-testid="campaign-art"');
    expect(html).toContain('data-testid="cta-lp-hero"');
    expect(html).toContain('data-testid="campaign-example"');
    expect(html).not.toContain("autoplay");
  });

  test("the five Model Lab pages keep their template", () => {
    for (const id of ["interview", "base_vs_yours", "marketers", "not_obsolete", "three_steps"]) {
      expect(AD_LANDINGS.find((l) => l.id === id)?.template ?? "model_lab").toBe("model_lab");
    }
  });

  test("map CTAs never set the Model Lab intent (from=lp, not from=model_lab)", () => {
    for (const landing of AD_LANDINGS.filter((l) => l.template === "career_map" && l.primaryCta === "map")) {
      expect(adLandingCareerMapHref(landing)).toMatch(/^\/map\?from=lp&lp=/);
    }
  });
});

describe.each(NEW_PAGES)("/lp/$slug", ({ id, slug, cta, h1 }) => {
  test("renders its message-matched hero", async () => {
    const html = await render(slug);
    expect(html).toContain(`data-testid="ad-landing-${id}"`);
    expect(html).toContain(h1);
    expect(html).not.toMatch(/open jobs|in demand|free trial.{0,40}\$99|\$299/i);
  });

  test("is noindexed", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ slug }) });
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });

  test("its CTA goes to the first step and carries the utm and ad parameters", async () => {
    const html = await render(slug, { ...AD_QUERY, utm_content: id });
    const href = heroCtaHref(html);
    expect(href.startsWith(cta)).toBe(true);
    const url = new URL(href, "https://www.myaiskilltutor.com");
    expect(url.searchParams.get("utm_source")).toBe("facebook");
    expect(url.searchParams.get("utm_campaign")).toBe("career_map_2026_12");
    expect(url.searchParams.get("utm_content")).toBe(id);
    expect(url.searchParams.get("utm_id")).toBe(AD_QUERY.utm_id);
    expect(url.searchParams.get("utm_term")).toBe(AD_QUERY.utm_term);
    expect(url.searchParams.get("ad_id")).toBe(AD_QUERY.ad_id);
    expect(url.searchParams.get("fbclid")).toBe(AD_QUERY.fbclid);
  });
});

describe("pages stay out of the sitemap", () => {
  test("no /lp/ URL is listed", async () => {
    const entries = await sitemap();
    expect(entries.some((entry) => entry.url.includes("/lp/"))).toBe(false);
  });
});

describe("counts are read from the snapshot at render time", () => {
  test("every counted title clears its floor today", () => {
    for (const landing of AD_LANDINGS) {
      for (const { title, min } of adLandingCountedTitles(landing)) {
        const count = getTitleCount(title);
        expect(count, `${landing.id}: ${title}`).not.toBeNull();
        expect(count!.count, `${landing.id}: ${title}`).toBeGreaterThanOrEqual(min);
        expect([POSTED_AS_MIN_POSTINGS, HEADLINE_MIN_POSTINGS]).toContain(min);
      }
      expect(adLandingCountsOk(landing), landing.id).toBe(true);
    }
  });

  test("the route page prints the to-title's dated count from the snapshot", async () => {
    const html = await render("map-store-ops");
    expect(html).toContain("About 8,290 US postings had this title in the last 30 days (checked Dec 10, 2026)");
    expect(html).toContain("Store Manager");
    expect(html).toContain("Operations Manager");
  });

  test("a newer count changes the page without a code change", async () => {
    applyTitleCountOverlay([{ title: "Operations Manager", count: 9001, checkedAt: "2026-12-17" }]);
    const html = await render("count-operations-manager");
    expect(html).toContain("Operations Manager: about 9,001 US postings in the last 30 days.");
    expect(html).toContain("Checked Dec 17, 2026.");
    expect(html).not.toContain("8,290");
  });

  test("a title that falls under the headline floor fails instead of shipping a stale number", async () => {
    applyTitleCountOverlay([{ title: "Operations Manager", count: HEADLINE_MIN_POSTINGS - 1, checkedAt: "2026-12-17" }]);
    const landing = getAdLanding("count-operations-manager")!;
    expect(adLandingCountsOk(landing)).toBe(false);
    await expect(render("count-operations-manager")).rejects.toThrow();
  });

  test("a route whose to-title falls under the shown floor fails too", async () => {
    applyTitleCountOverlay([{ title: "Customer Success Manager", count: POSTED_AS_MIN_POSTINGS - 1, checkedAt: "2026-12-17" }]);
    expect(adLandingCountsOk(getAdLanding("map-customer-success")!)).toBe(false);
  });
});

describe("withCarriedQuery", () => {
  test("adds only attribution keys and keeps the target's own query", () => {
    const href = withCarriedQuery("/map?from=lp&lp=x", { utm_source: "facebook", ad_id: "1", email: "a@b.c", from: "evil" });
    const url = new URL(href, "https://x.test");
    expect(url.searchParams.get("from")).toBe("lp");
    expect(url.searchParams.get("utm_source")).toBe("facebook");
    expect(url.searchParams.get("ad_id")).toBe("1");
    expect(url.searchParams.get("email")).toBeNull();
  });

  test("leaves the href alone with no attribution", () => {
    expect(withCarriedQuery("/map?from=lp", {})).toBe("/map?from=lp");
  });
});
