import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  DEFAULT_LEARNER_SITES_DOMAIN,
  getLearnerSitesDomain,
  isLearnerSiteHandle,
  learnerSiteUrl,
  normalizeLearnerSitesDomain,
  parseLearnerSiteHost,
  resolveLearnerSitePath,
} from "@/lib/learner-sites";
import { learnerSiteCanonical } from "@/lib/learner-site-canonical";

const root = process.cwd();
const read = (file: string) => readFileSync(path.resolve(root, file), "utf8");

describe("learner sites domain", () => {
  test("defaults to myaiskilltutor.app and reads LEARNER_SITES_DOMAIN", () => {
    expect(DEFAULT_LEARNER_SITES_DOMAIN).toBe("myaiskilltutor.app");
    expect(getLearnerSitesDomain({})).toBe("myaiskilltutor.app");
    expect(getLearnerSitesDomain({ LEARNER_SITES_DOMAIN: "  " })).toBe("myaiskilltutor.app");
    expect(getLearnerSitesDomain({ LEARNER_SITES_DOMAIN: "Sites.Example.TEST" })).toBe("sites.example.test");
  });

  test("normalizes scheme, wildcard, port, path and trailing dots", () => {
    expect(normalizeLearnerSitesDomain("https://myaiskilltutor.app/")).toBe("myaiskilltutor.app");
    expect(normalizeLearnerSitesDomain("*.myaiskilltutor.app")).toBe("myaiskilltutor.app");
    expect(normalizeLearnerSitesDomain("localhost:6396")).toBe("localhost");
    expect(normalizeLearnerSitesDomain("myaiskilltutor.app.")).toBe("myaiskilltutor.app");
  });

  test("builds the subdomain address", () => {
    expect(learnerSiteUrl("jordan-lee", "myaiskilltutor.app")).toBe("https://jordan-lee.myaiskilltutor.app");
    expect(learnerSiteUrl("jordan-lee", "myaiskilltutor.app", "/log/first-post")).toBe("https://jordan-lee.myaiskilltutor.app/log/first-post");
    expect(learnerSiteUrl("jordan-lee", "myaiskilltutor.app", "/")).toBe("https://jordan-lee.myaiskilltutor.app");
  });
});

describe("host to handle parsing", () => {
  const domain = "myaiskilltutor.app";

  test("a handle subdomain is a learner site", () => {
    expect(parseLearnerSiteHost("jordan-lee.myaiskilltutor.app", domain)).toEqual({ kind: "learner", handle: "jordan-lee" });
    expect(parseLearnerSiteHost("Jordan-Lee.MyAISkillTutor.app", domain)).toEqual({ kind: "learner", handle: "jordan-lee" });
    expect(parseLearnerSiteHost("jordan-lee.myaiskilltutor.app:443", domain)).toEqual({ kind: "learner", handle: "jordan-lee" });
    expect(parseLearnerSiteHost("jordan-lee.myaiskilltutor.app.", domain)).toEqual({ kind: "learner", handle: "jordan-lee" });
    expect(parseLearnerSiteHost("ab2.myaiskilltutor.app", domain)).toEqual({ kind: "learner", handle: "ab2" });
  });

  test("the apex, www, the main site and other domains are not learner sites", () => {
    expect(parseLearnerSiteHost("myaiskilltutor.app", domain)).toBeNull();
    expect(parseLearnerSiteHost("www.myaiskilltutor.app", domain)).toBeNull();
    expect(parseLearnerSiteHost("WWW.myaiskilltutor.app", domain)).toBeNull();
    expect(parseLearnerSiteHost("www.myaiskilltutor.com", domain)).toBeNull();
    expect(parseLearnerSiteHost("jordan-lee.myaiskilltutor.com", domain)).toBeNull();
    expect(parseLearnerSiteHost("evilmyaiskilltutor.app", domain)).toBeNull();
    expect(parseLearnerSiteHost("jordan-lee.myaiskilltutor.app.evil.test", domain)).toBeNull();
    expect(parseLearnerSiteHost("", domain)).toBeNull();
    expect(parseLearnerSiteHost(null, domain)).toBeNull();
    expect(parseLearnerSiteHost(undefined, domain)).toBeNull();
  });

  test("labels that break the handle rules are invalid (404), not a fallback", () => {
    for (const host of [
      "a.b.myaiskilltutor.app",
      "-jordan.myaiskilltutor.app",
      "jordan-.myaiskilltutor.app",
      "jordan--lee.myaiskilltutor.app",
      "jordan_lee.myaiskilltutor.app",
      `${"a".repeat(64)}.myaiskilltutor.app`,
    ]) {
      expect(parseLearnerSiteHost(host, domain), host).toEqual({ kind: "invalid" });
    }
  });

  test("handle shape matches the existing handle rules", () => {
    expect(isLearnerSiteHandle("jordan-lee")).toBe(true);
    expect(isLearnerSiteHandle("jordan-lee-2")).toBe(true);
    expect(isLearnerSiteHandle("www")).toBe(false);
    expect(isLearnerSiteHandle("Jordan")).toBe(false);
    expect(isLearnerSiteHandle("")).toBe(false);
    expect(isLearnerSiteHandle(null)).toBe(false);
  });

  test("follows LEARNER_SITES_DOMAIN", () => {
    expect(parseLearnerSiteHost("jordan-lee.localhost:6396", "localhost")).toEqual({ kind: "learner", handle: "jordan-lee" });
    expect(parseLearnerSiteHost("jordan-lee.myaiskilltutor.app", "sites.example.test")).toBeNull();
  });
});

describe("paths on a learner subdomain", () => {
  test("/ and the proof site's sub-pages are served from /u/{handle}", () => {
    expect(resolveLearnerSitePath("jordan-lee", "/")).toEqual({ action: "rewrite", pathname: "/u/jordan-lee" });
    expect(resolveLearnerSitePath("jordan-lee", "")).toEqual({ action: "rewrite", pathname: "/u/jordan-lee" });
    expect(resolveLearnerSitePath("jordan-lee", "/projects/eval-set")).toEqual({ action: "rewrite", pathname: "/u/jordan-lee/projects/eval-set" });
    expect(resolveLearnerSitePath("jordan-lee", "/log/first-post")).toEqual({ action: "rewrite", pathname: "/u/jordan-lee/log/first-post" });
  });

  test("links to /u/{handle}/... stay on the subdomain", () => {
    expect(resolveLearnerSitePath("jordan-lee", "/u/jordan-lee")).toEqual({ action: "redirect-site", pathname: "/" });
    expect(resolveLearnerSitePath("jordan-lee", "/u/jordan-lee/")).toEqual({ action: "redirect-site", pathname: "/" });
    expect(resolveLearnerSitePath("jordan-lee", "/u/jordan-lee/log/first-post")).toEqual({ action: "redirect-site", pathname: "/log/first-post" });
    expect(resolveLearnerSitePath("jordan-lee", "/u/jordan-lee/projects/eval-set")).toEqual({ action: "redirect-site", pathname: "/projects/eval-set" });
  });

  test("dashboard, sign-in, private API routes and every other page go to the main site", () => {
    for (const pathname of [
      "/dashboard",
      "/dashboard/proof/site",
      "/sign-in",
      "/sign-up",
      "/onboarding/start",
      "/api/proof/site",
      "/api/model-lab/runs",
      "/api/career-map",
      "/map",
      "/gallery",
      "/u/someone-else",
      "/u/jordan-lee-2",
      "/u/jordan-lee/settings",
      "/llms.txt",
    ]) {
      expect(resolveLearnerSitePath("jordan-lee", pathname), pathname).toEqual({ action: "redirect-main" });
    }
  });

  test("what the public page calls from the browser passes through", () => {
    for (const pathname of [
      "/api/voice-models/public/jordan-lee/my-voice/run",
      "/api/og/profile/jordan-lee",
      "/api/analytics/funnel",
      "/api/analytics/conversion",
    ]) {
      expect(resolveLearnerSitePath("jordan-lee", pathname), pathname).toEqual({ action: "pass" });
    }
  });

  test("robots.txt and sitemap.xml are the host's own (app/u/[handle]/robots.txt and sitemap.xml)", () => {
    expect(resolveLearnerSitePath("jordan-lee", "/robots.txt")).toEqual({ action: "rewrite", pathname: "/u/jordan-lee/robots.txt" });
    expect(resolveLearnerSitePath("jordan-lee", "/sitemap.xml")).toEqual({ action: "rewrite", pathname: "/u/jordan-lee/sitemap.xml" });
  });
});

describe("canonical on the learner's own address", () => {
  const domain = "myaiskilltutor.app";

  test("only for public pages of real, non-example handles", () => {
    expect(learnerSiteCanonical({ handle: "jordan-lee", isPublic: true }, domain)).toBe("https://jordan-lee.myaiskilltutor.app");
    expect(learnerSiteCanonical({ handle: "jordan-lee", isPublic: true, path: "/projects/eval-set" }, domain)).toBe(
      "https://jordan-lee.myaiskilltutor.app/projects/eval-set",
    );
    expect(learnerSiteCanonical({ handle: "jordan-lee", isPublic: false }, domain)).toBeNull();
    expect(learnerSiteCanonical({ handle: "e2e-flow-user", isPublic: true }, domain)).toBeNull();
    expect(learnerSiteCanonical({ handle: "maya-ortiz", isPublic: true }, domain)).toBeNull();
    expect(learnerSiteCanonical({ handle: "alex-chen-ai", isPublic: true }, domain)).toBeNull();
  });
});

describe("proxy wiring", () => {
  const proxy = read("apps/web/proxy.ts");

  test("learner subdomains are handled before the session and private-route checks", () => {
    const hostCheck = proxy.indexOf("parseLearnerSiteHost(");
    const authCall = proxy.indexOf("await auth()");
    const privateCheck = proxy.indexOf("isPrivateRoute(req) && !isPublicRoute(req)");
    expect(hostCheck).toBeGreaterThan(-1);
    expect(hostCheck).toBeLessThan(authCall);
    expect(hostCheck).toBeLessThan(privateCheck);
  });

  test("the subdomain never forwards a user id and the marker header cannot be forged", () => {
    const learnerFn = proxy.slice(proxy.indexOf("function learnerSiteResponse"), proxy.indexOf("export default clerkMiddleware"));
    expect(learnerFn).toContain('requestHeaders.delete("x-user-id")');
    expect(learnerFn).not.toContain('requestHeaders.set("x-user-id"');
    expect(learnerFn).toContain("requestHeaders.delete(LEARNER_SITE_HEADER)");
    const mainFlow = proxy.slice(proxy.indexOf("export default clerkMiddleware"));
    expect(mainFlow).toContain("requestHeaders.delete(LEARNER_SITE_HEADER)");
  });

  test("unknown main-site paths still fall through to the 404 page", () => {
    // Only these areas need a session; everything else not public reaches app/not-found.tsx.
    expect(proxy).toContain('"/dashboard(.*)"');
    expect(proxy).toMatch(/const isPrivateRoute = createRouteMatcher\(\[\s*"\/dashboard\(\.\*\)",\s*"\/emails\(\.\*\)",\s*"\/api\/\(\.\*\)",\s*"\/trpc\(\.\*\)",\s*\]\)/);
  });
});
