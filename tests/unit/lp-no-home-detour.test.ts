import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";

vi.stubGlobal("React", React);
vi.mock("@/lib/auth", () => ({ getAuthSeed: vi.fn(async () => null) }));

import AdLandingPage from "@/app/lp/[slug]/page";
import { AD_LANDINGS } from "@/lib/ad-landings";

const root = path.resolve(__dirname, "../..");

async function render(slug: string) {
  const element = await AdLandingPage({ params: Promise.resolve({ slug }), searchParams: Promise.resolve({}) });
  return renderToStaticMarkup(element).replace(/&amp;/g, "&");
}

/** Links to the home page (/ or /#…) in the markup before the hero's main button, header logo excepted. */
function homeLinksBeforeHeroCta(html: string): string[] {
  const before = html.slice(0, html.indexOf('data-testid="cta-lp-hero"'));
  const links: string[] = [];
  for (const match of before.matchAll(/<a ([^>]*)>/g)) {
    const attrs = match[1];
    const href = /href="([^"]*)"/.exec(attrs)?.[1] ?? "";
    if (attrs.includes('data-testid="remap-brand"')) continue;
    if (href === "/" || href.startsWith("/#") || href.startsWith("/?")) links.push(href);
  }
  return links;
}

const CAREER_MAP_PAGES = AD_LANDINGS.filter((landing) => landing.template === "career_map" && landing.primaryCta === "map");

/**
 * 2026-12-11: the career_map /lp pages had a "See a sample Career Map" button
 * to /#example, which sent ad visitors from their matched page to the home
 * page (and logged a second, home landing_page_viewed). It is gone.
 */
describe("/lp career-map pages keep the visitor on the page", () => {
  test("no sample button to the home page", async () => {
    expect(CAREER_MAP_PAGES.length).toBeGreaterThan(0);
    for (const landing of CAREER_MAP_PAGES) {
      const html = await render(landing.slug);
      expect(html, landing.slug).not.toContain('href="/#example"');
      expect(html, landing.slug).not.toContain('data-testid="cta-lp-hero-secondary"');
      expect(html, landing.slug).toContain('data-testid="cta-lp-hero"');
    }
  });

  test("the only home-page link before the main button is the header's How it works (known, reported to the owner)", async () => {
    for (const landing of AD_LANDINGS.filter((entry) => entry.template === "career_map" || entry.template === "offer")) {
      const html = await render(landing.slug);
      expect(homeLinksBeforeHeroCta(html), landing.slug).toEqual(["/#how", "/#how"]);
    }
  });

  test("the hero checklist is a real bulleted list", async () => {
    const html = await render("map-store-ops");
    expect(html).toMatch(/<ul class="rm-bullets" data-testid="lp-bullets"><li/);
    const css = readFileSync(path.join(root, "apps/web/app/remap.css"), "utf8");
    const rule = css.slice(css.indexOf(".rm-bullets {"), css.indexOf("}", css.indexOf(".rm-bullets {")));
    expect(rule).toContain("list-style: disc outside");
    expect(rule).toContain("display: block");
    expect(css).toMatch(/\.rm-bullets > li \{\s*display: list-item;/);
  });
});
