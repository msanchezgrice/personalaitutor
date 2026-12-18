import { describe, expect, test } from "vitest";
import nextConfig from "../../apps/web/next.config";

/**
 * Prod funnel audit (2026-07): the CSP blocked https://www.googletagmanager.com
 * so the Google tag (gtag.js) never loaded and no Google Ads / GA4 conversion
 * ever fired. Adapted from the parked park/wip-funnel-tests attempt, trimmed
 * to the minimum sources GA4 + Google Ads conversion tracking actually need
 * (the parked wildcard/server-side-GTM domains are not in use).
 */

async function readCspDirectives() {
  const headerRules = await nextConfig.headers?.();
  const csp = headerRules
    ?.flatMap((rule) => rule.headers)
    .find((header) => header.key === "Content-Security-Policy")
    ?.value ?? "";

  const directives = new Map<string, string>();
  for (const directive of csp.split(";")) {
    const trimmed = directive.trim();
    if (!trimmed) continue;
    directives.set(trimmed.split(" ")[0], trimmed);
  }
  return directives;
}

describe("content security policy allows the Google tag", () => {
  test("script-src allows the gtag.js loader and remarketing scripts, and no longer the feedback widget", async () => {
    const directives = await readCspDirectives();
    const scriptSrc = directives.get("script-src") ?? "";
    expect(scriptSrc).toContain("https://www.googletagmanager.com");
    expect(scriptSrc).toContain("https://googleads.g.doubleclick.net");
    expect(scriptSrc).toContain("https://www.googleadservices.com");
    expect(scriptSrc).not.toContain("https://selfimprove-iota.vercel.app");
    expect(scriptSrc).not.toContain("https://shipsitself.com");
    expect(scriptSrc).not.toContain("https://cdn.tailwindcss.com");
  });

  test("connect-src allows GA4 + Google Ads measurement endpoints", async () => {
    const directives = await readCspDirectives();
    const connectSrc = directives.get("connect-src") ?? "";
    expect(connectSrc).toContain("https://www.google-analytics.com");
    expect(connectSrc).toContain("https://analytics.google.com");
    expect(connectSrc).toContain("https://stats.g.doubleclick.net");
    expect(connectSrc).toContain("https://www.googletagmanager.com");
    expect(connectSrc).toContain("https://www.google.com");
    expect(connectSrc).toContain("https://ad.doubleclick.net");
    expect(connectSrc).toContain("https://googleads.g.doubleclick.net");
    expect(connectSrc).not.toContain("https://selfimprove-iota.vercel.app");
    expect(connectSrc).not.toContain("https://shipsitself.com");
  });

  test("img-src already permits any https image beacon", async () => {
    // Google measurement pixel fallbacks (google-analytics.com,
    // googleads.g.doubleclick.net, www.google.com) are covered by the blanket
    // https: source — no explicit additions required.
    const directives = await readCspDirectives();
    expect(directives.get("img-src")).toContain("https:");
  });

  test("frame-src and form-action allow Meta Pixel and Google Ads beacons without console CSP errors", async () => {
    const directives = await readCspDirectives();
    expect(directives.get("frame-src")).toContain("https://td.doubleclick.net");
    expect(directives.get("frame-src")).toContain("https://www.facebook.com");
    expect(directives.get("form-action")).toContain("https://www.facebook.com");
  });

  test("pre-existing sources stay untouched", async () => {
    const directives = await readCspDirectives();
    expect(directives.get("script-src")).toContain("https://connect.facebook.net");
    expect(directives.get("connect-src")).toContain("https://*.posthog.com");
    expect(directives.get("frame-src")).toContain("https://challenges.cloudflare.com");
    expect(directives.get("default-src")).toBe("default-src 'self'");
  });

  test("Google Ads remarketing and conversion hosts are allowed (2026-11-26)", async () => {
    const directives = await readCspDirectives();
    const scriptSrc = directives.get("script-src") ?? "";
    const connectSrc = directives.get("connect-src") ?? "";
    for (const host of ["https://googleads.g.doubleclick.net", "https://www.googleadservices.com", "https://www.google.com"]) {
      expect(scriptSrc).toContain(host);
    }
    for (const host of [
      "https://www.google.com",
      "https://googleads.g.doubleclick.net",
      "https://www.googleadservices.com",
      "https://*.g.doubleclick.net",
      "https://www.facebook.com",
      "https://connect.facebook.net",
    ]) {
      expect(connectSrc).toContain(host);
    }
    expect(directives.get("frame-src")).toContain("https://*.g.doubleclick.net");
  });

  test("nothing is loosened to a wildcard", async () => {
    const directives = await readCspDirectives();
    for (const directive of directives.values()) {
      expect(directive.split(" ")).not.toContain("*");
      expect(directive.split(" ")).not.toContain("'unsafe-eval'");
    }
    expect(directives.get("frame-ancestors")).toBe("frame-ancestors 'none'");
  });

  test("map result pages send no full URL as referrer", async () => {
    const headerRules = (await nextConfig.headers?.()) ?? [];
    const mapRule = headerRules.find((rule) => rule.source === "/map/:token");
    expect(mapRule?.headers).toEqual([{ key: "Referrer-Policy", value: "strict-origin" }]);
    // Last match wins in Next.js, so the map rule must come after the global one.
    expect(headerRules.indexOf(mapRule!)).toBeGreaterThan(headerRules.findIndex((rule) => rule.source === "/(.*)"));
  });
});

test("preview sign-in can reach only the configured development instance", async () => {
  const key = "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY";
  const previous = process.env[key];
  try {
    const origin = "example-01.clerk.accounts.dev";
    process.env[key] = "pk_test_" + Buffer.from(origin + "$").toString("base64");
    const sources = (await readCspDirectives()).get("connect-src");
    expect(sources).toContain("https://" + origin);
    expect(sources).not.toContain("https://*.clerk.accounts.dev");
    process.env[key] = "pk_live_" + Buffer.from(origin + "$").toString("base64");
    expect((await readCspDirectives()).get("connect-src")).not.toContain(origin);
  } finally {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
});
