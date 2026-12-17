import * as React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { afterEach, describe, expect, test, vi } from "vitest";

const { mockGetAuthSeed } = vi.hoisted(() => ({
  mockGetAuthSeed: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ getAuthSeed: mockGetAuthSeed }));
vi.mock("@/lib/runtime", () => ({
  runtimeListTalent: async () => [],
  runtimeFindUserByHandle: async () => null,
  runtimeListProjectsByUser: async () => [],
}));

import PricingPage, { metadata } from "@/app/pricing/page";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { SignUpPricingPanel } from "../../apps/web/app/sign-up/sign-up-offer-panels";
import { CAREER_MAP_SIGNED_IN_HREF, PRICING_MONTHLY_SIGNUP_HREF, PRICING_SIGNUP_HREF } from "@/lib/career-map/constants";

vi.stubGlobal("React", React);

afterEach(() => {
  mockGetAuthSeed.mockReset();
});

describe("/pricing page", () => {
  test("exports indexable canonical metadata", () => {
    expect(metadata.title).toBe("Pricing | My AI Skill Tutor");
    expect(metadata.alternates?.canonical).toBe("/pricing");
    expect(metadata.robots).toEqual({ index: true, follow: true });
    expect(String(metadata.description)).toContain("$99");
    expect(String(metadata.description)).toContain("$49.99/mo");
    expect(String(metadata.description).length).toBeLessThanOrEqual(160);
  });

  test("renders single h1, free map + $99 90-day pass + monthly fallback, and JSON-LD", async () => {
    mockGetAuthSeed.mockResolvedValue(null);
    const html = renderToStaticMarkup(await PricingPage());

    expect(html.match(/<h1\b/g)).toHaveLength(1);
    const plansSection = html.split('data-testid="pricing-plans"')[1]?.split("</section>")[0] ?? "";
    expect(plansSection.match(/<h2\b/g)).toHaveLength(2);
    expect(plansSection).not.toContain("<h3");
    expect(html).toContain('data-testid="pricing-page"');
    expect(html).toContain('data-testid="pricing-plans"');
    expect(html).toContain("90-Day Career Switch");
    expect(html).toContain("$99");
    expect(html).toContain("Prefer monthly? $49.99/mo with a 7-day trial");
    expect(html).toContain(PRICING_SIGNUP_HREF.replace(/&/g, "&amp;"));
    expect(html).toContain(PRICING_MONTHLY_SIGNUP_HREF.replace(/&/g, "&amp;"));
    expect(html).toContain('href="/workspace"');
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(html).toContain('"@type":"FAQPage"');
    expect(html).not.toMatch(/Miguel\s+Sanchez/i);
  });

  test("explains the job search pass before the separate training plans", async () => {
    mockGetAuthSeed.mockResolvedValue(null);
    const html = renderToStaticMarkup(await PricingPage());
    const search = html.split('data-testid="job-search-pricing"')[1]?.split("</section>")[0] ?? "";
    expect(search).toContain("First application");
    expect(search).toContain("$19");
    expect(search).toContain("30 days");
    expect(search).toContain("No automatic renewal");
    expect(search).toContain('href="/"');
    expect(search).not.toContain("checkout.stripe.com");
    expect(html.indexOf("job-search-pricing")).toBeLessThan(html.indexOf('data-testid="pricing-plans"'));
    expect(html).toContain("Training and portfolio");
    expect(String(metadata.description)).toContain("$19");
  });

  test("answers job application questions on screen and in the FAQ data", async () => {
    mockGetAuthSeed.mockResolvedValue(null);
    const html = renderToStaticMarkup(await PricingPage());
    expect(html).not.toContain("draw your map and nothing else");
    expect(html.match(/Do I need a pass to apply/g)).toHaveLength(2);
    expect(html).toContain("does not renew");
    expect(html).toContain("You submit your application");
    expect(html).toContain("What happens to my résumé?");
  });

  test("signed-in visitors get the Proof Studio CTA on /pricing", async () => {
    mockGetAuthSeed.mockResolvedValue({ userId: "user_123", name: "Alex" });
    const html = renderToStaticMarkup(await PricingPage());
    expect(html).toContain(`href="${CAREER_MAP_SIGNED_IN_HREF}"`);
    expect(html).toContain("Open Proof Studio");
    expect(html).not.toContain("Career Builder");
    expect(html).toContain('data-testid="nav-dashboard"');
  });

  test("is wired into sitemap, robots, proxy public routes, and navigation", async () => {
    const urls = (await sitemap()).map((entry) => new URL(entry.url).pathname);
    expect(urls).toContain("/pricing");

    const rules = robots().rules;
    const rule = Array.isArray(rules) ? rules[0] : rules;
    expect([rule.allow].flat()).toContain("/pricing");

    const proxy = readFileSync(path.resolve(process.cwd(), "apps/web/proxy.ts"), "utf8");
    expect(proxy).toContain('"/pricing"');

    const chrome = readFileSync(path.resolve(process.cwd(), "apps/web/components/remap/site-chrome.tsx"), "utf8");
    expect(chrome).not.toContain('href: "/pricing"');
    expect(chrome).toContain('{ href: "/workspace", label:'); // footer group link
  });
});

describe("sign-up pricing plan continuity", () => {
  test("highlights the monthly plan for plan=month, and an old plan=year link falls back to the default offer", () => {
    const monthlyHtml = renderToStaticMarkup(React.createElement(SignUpPricingPanel, { plan: "month" }));
    expect(monthlyHtml).toContain("Monthly · $49.99/mo · 7-day free trial");
    expect(monthlyHtml).toContain("Free for 7 days, then $49.99/mo");
    expect(monthlyHtml).toContain("Monthly: $49.99/mo with a 7-day trial");

    const annualHtml = renderToStaticMarkup(React.createElement(SignUpPricingPanel, { plan: "year" }));
    expect(annualHtml).toContain("90-Day Career Switch · $99 one-time");
    expect(annualHtml).not.toMatch(/annual|\$299|\/yr\b/i);

    const defaultHtml = renderToStaticMarkup(React.createElement(SignUpPricingPanel));
    expect(defaultHtml).toContain("90-Day Career Switch · $99 one-time");

    // The pass button's own link names its plan, so sign-up and the billing gate both lead with it.
    const passPlan = new URL(`http://x${PRICING_SIGNUP_HREF}`).searchParams.get("plan");
    expect(passPlan).toBe("career_switch_90d");
    const passHtml = renderToStaticMarkup(React.createElement(SignUpPricingPanel, { plan: passPlan }));
    expect(passHtml).toContain("90-Day Career Switch · $99 one-time");
  });
});
