import * as React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { describe, expect, test, vi } from "vitest";

import { LandingPage, type LandingPageProps } from "@/components/landing/landing-page";
import { HERO_MAP_FROM_HOME_PATH, HERO_MAP_PATH, submitHeroDraft } from "@/components/landing/hero-form";
import { LANDING_CTA_SELECTOR } from "@/components/home-page-tracking";
import { CAREER_MAP_DRAFT_STORAGE_KEY, CAREER_MAP_SIGNED_IN_HREF, LAUNCH_FILM_SRC, PRICING_SIGNUP_HREF } from "@/lib/career-map/constants";

vi.stubGlobal("React", React);

function render(overrides: Partial<LandingPageProps> = {}) {
  return renderToStaticMarkup(React.createElement(LandingPage, { signedIn: false, remappedRoutes: [], guides: [], ...overrides }));
}

/** The opening tag of the element carrying `data-testid="<id>"`. */
function tagFor(html: string, testId: string) {
  const at = html.indexOf(`data-testid="${testId}"`);
  if (at < 0) return null;
  const start = html.lastIndexOf("<", at);
  return html.slice(start, html.indexOf(">", at) + 1);
}

function attr(tag: string, name: string) {
  return tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;
}

describe("landing page selectors", () => {
  test("every primary CTA has its stable test id and an agent action", () => {
    const html = render();
    const expected: Array<[string, string, string | null]> = [
      ["cta-map-career-nav", "a", "/map"],
      ["cta-map-career-hero", "button", null],
      ["cta-upload-resume-hero", "a", "/map?upload=1"],
      ["cta-map-career-pricing", "a", "/map"],
      ["cta-start-trial-pricing", "a", PRICING_SIGNUP_HREF.replace(/&/g, "&amp;")],
      ["cta-map-career-bottom", "a", "/map"],
    ];
    for (const [testId, element, href] of expected) {
      const tag = tagFor(html, testId);
      expect(tag, testId).not.toBeNull();
      expect(tag!.startsWith(`<${element}`), testId).toBe(true);
      expect(attr(tag!, "data-agent-action"), testId).toBeTruthy();
      if (href) expect(attr(tag!, "href"), testId).toBe(href);
    }
    expect(html.match(/data-testid="cta-map-career-nav"/g)).toHaveLength(1);
  });

  test("hero submit is a real submit button inside a form that falls back to /map without JS", () => {
    const html = render();
    const form = tagFor(html, "hero-map-form")!;
    expect(attr(form, "action")).toBe("/map");
    expect(attr(form, "method")).toBe("get");
    expect(attr(tagFor(html, "cta-map-career-hero")!, "type")).toBe("submit");
    // The textarea has no name, so résumé text never lands in a URL.
    const textarea = html.slice(html.indexOf("<textarea"), html.indexOf(">", html.indexOf("<textarea")) + 1);
    expect(textarea).toContain('id="hero-background"');
    expect(textarea).not.toMatch(/\sname=/);
    expect(html).toContain('<label for="hero-background"');
  });

  test("pricing pass CTA goes to sign-up when signed out and to Proof Studio when signed in", () => {
    const signedOut = tagFor(render({ signedIn: false }), "cta-start-trial-pricing")!;
    expect(attr(signedOut, "href")).toBe(PRICING_SIGNUP_HREF.replace(/&/g, "&amp;"));
    // Sign-up returns to the billing gate with the 90-day plan picked, then on to Proof Studio.
    const redirect = new URL(`http://x${PRICING_SIGNUP_HREF}`).searchParams.get("redirect_url")!;
    expect(redirect).toBe("/dashboard?return_to=%2Fdashboard%2Fproof&plan=career_switch_90d");

    const signedInHtml = render({ signedIn: true });
    const signedIn = tagFor(signedInHtml, "cta-start-trial-pricing")!;
    expect(attr(signedIn, "href")).toBe(CAREER_MAP_SIGNED_IN_HREF);
    expect(signedInHtml).toContain("Open Proof Studio");
    expect(signedInHtml).not.toContain("Career Builder");
    expect(signedInHtml).toContain("nav-dashboard");
    const monthly = tagFor(render({ signedIn: false }), "cta-monthly-pricing")!;
    expect(attr(monthly, "href")).toContain("plan=month");
  });

  test("the launch film is off the page (it shows retired titles); the stats band follows the trust line", () => {
    const html = render();
    expect(tagFor(html, "launch-film")).toBeNull();
    expect(tagFor(html, "cta-play-film")).toBeNull();
    expect(html).not.toContain('id="film-heading"');
    expect(html).not.toContain(LAUNCH_FILM_SRC);
    const trust = html.indexOf('data-testid="landing-trust-strip"');
    const stats = html.indexOf('data-testid="landing-stats"');
    expect(trust).toBeGreaterThan(-1);
    expect(stats).toBeGreaterThan(trust);
    // No section between them: the only <section in the slice is the stats band's own tag.
    expect(html.slice(trust, stats).match(/<section/g) ?? []).toHaveLength(1);
  });

  test("hero network map is inline SVG with an accessible description", () => {
    const html = render();
    const svg = tagFor(html, "hero-network-map")!;
    expect(svg.startsWith("<svg")).toBe(true);
    expect(attr(svg, "role")).toBe("img");
    expect(attr(svg, "aria-label")).toContain("A green route connects Senior Marketing Manager to Product Marketing Manager.");
    for (const station of ["QA Tester", "Senior Marketing Manager", "Copywriter", "Product Marketing Manager", "AI Trainer", "AI Product Manager", "No route, until now", "Maya"]) {
      expect(html).toContain(`>${station}</text>`);
    }
    // Every green station is a real posted title, never a coined one.
    for (const coined of ["Go-to-Market Engineer", "Model Evaluator", "Agent Ops", "Lifecycle Automation"]) expect(html).not.toContain(`>${coined}</text>`);
  });

  test("homepage stays short: no Remapped, tutor or Guides sections (they live in the nav)", () => {
    const routes = Array.from({ length: 3 }, (_, index) => ({ slug: `route-${index}`, fromTitle: `Old ${index}`, toTitle: `New ${index}` }));
    const guides = [{ slug: "my-job-is-disappearing", title: "My job is disappearing", description: "What to do next.", category: "Career Proof", readingTime: "7 min read" }];
    const html = render({ remappedRoutes: routes, guides });
    expect(html).not.toContain('id="remapped"');
    expect(html).not.toContain('data-testid="landing-guides"');
    expect(html).not.toContain('id="tutor-heading"');
  });

  test("page uses the rm design system and no legacy dark or Gemini shell markup", () => {
    const html = render();
    expect(html).toMatch(/<div class="rm [^"]*" data-testid="landing-page"/);
    expect(html).not.toContain("data-gemini-shell");
    expect(html).not.toMatch(/class="[^"]*\b(text-white|bg-black|glass|btn-primary)\b/);
    expect(html.indexOf('<header class="rm-header"')).toBeLessThan(html.indexOf("<h1"));
  });
});

describe("hero draft hand-off to /map", () => {
  function memoryStorage() {
    const data = new Map<string, string>();
    return { data, setItem: (key: string, value: string) => void data.set(key, value) };
  }

  test("stores the trimmed draft and goes to /map?from=home", () => {
    const storage = memoryStorage();
    expect(submitHeroDraft("  Senior marketing manager at a game studio  ", storage)).toBe(HERO_MAP_FROM_HOME_PATH);
    expect(HERO_MAP_FROM_HOME_PATH).toBe("/map?from=home");
    // One line of prose is a description; a multi-line résumé is a paste.
    expect(JSON.parse(storage.data.get(CAREER_MAP_DRAFT_STORAGE_KEY)!)).toEqual({ text: "Senior marketing manager at a game studio", source: "describe" });
    const resume = ["Maya Ortiz", "Senior Marketing Manager", "- Planned 4 launches", "- Wrote player emails", "- Grew a Discord community"].join("\n");
    submitHeroDraft(resume, storage);
    expect(JSON.parse(storage.data.get(CAREER_MAP_DRAFT_STORAGE_KEY)!)).toEqual({ text: resume, source: "paste" });
  });

  test("empty text goes to /map and stores nothing", () => {
    const storage = memoryStorage();
    expect(submitHeroDraft("   \n ", storage)).toBe(HERO_MAP_PATH);
    expect(storage.data.size).toBe(0);
  });

  test("blocked storage still reaches /map, without the auto-start", () => {
    expect(submitHeroDraft("Some text", null)).toBe("/map");
    const throwing = { setItem: () => { throw new Error("QuotaExceededError"); } };
    expect(submitHeroDraft("Some text", throwing)).toBe("/map");
  });
});

describe("landing tracking and first paint", () => {
  test("tracking selector covers map links, trial links and cta test ids", () => {
    expect(LANDING_CTA_SELECTOR).toContain("a[href^='/map']");
    expect(LANDING_CTA_SELECTOR).toContain("a[href*='/sign-up']");
    expect(LANDING_CTA_SELECTOR).toContain("[data-testid^='cta-']");
  });

  test("the landing stylesheet drops the first-paint loader once the page is in the DOM", () => {
    const css = readFileSync(path.resolve(process.cwd(), "apps/web/components/landing/landing.module.css"), "utf8");
    expect(css).toContain(':global(html[data-path="/"]):has(.page) :global([data-shell-loader="1"])');
  });

  test("hero map animation is CSS only and switched off for reduced motion", () => {
    const css = readFileSync(path.resolve(process.cwd(), "apps/web/components/landing/hero-network-map.module.css"), "utf8");
    const motionBlock = css.indexOf("@media (prefers-reduced-motion: no-preference)");
    expect(motionBlock).toBeGreaterThan(-1);
    // Every animation declaration lives inside the no-preference block.
    const firstAnimation = css.indexOf("animation:");
    expect(firstAnimation).toBeGreaterThan(motionBlock);
  });
});
