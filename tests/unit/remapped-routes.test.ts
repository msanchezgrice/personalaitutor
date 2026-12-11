import { describe, expect, test } from "vitest";
import { CAREER_MAP_TITLE_IDS, LIVE_FAMILY_IDS, displayHeadline, getCareerMapTitle, getFamily, isOfferable } from "@aitutor/shared";
import {
  REMAPPED_REDIRECTS,
  REMAPPED_ROUTES,
  describeRemappedRoute,
  formatRemappedDate,
  getRelatedRemappedRoutes,
  getRemappedDestination,
  getRemappedDestinationRole,
  getRemappedNearbyStops,
  getRemappedRoute,
  isLinkableRemappedHref,
  listRemappedRoutes,
} from "@/lib/remapped/routes";
import { aiCareerGuideArticles } from "@/lib/ai-career-guides-content";

const LAUNCH = new Date("2026-11-25T12:00:00Z");

function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function allCopy(route: (typeof REMAPPED_ROUTES)[number]): string[] {
  return [
    route.fromTitle,
    route.fromField,
    route.intro,
    ...route.translations.flatMap((row) => [row.before, row.now, row.explanation]),
    ...route.gaps.flatMap((gap) => [gap.gap, gap.closeWith]),
    route.firstProject.title,
    ...route.firstProject.steps,
    ...route.watchOuts,
  ];
}

describe("Remapped library content", () => {
  test("has the assigned routes, each ending at a real posted title", () => {
    expect(REMAPPED_ROUTES).toHaveLength(11);
    const pairs = REMAPPED_ROUTES.map((route) => `${route.fromTitle} -> ${route.toTitleId}`);
    expect(pairs).toEqual([
      "Growth Marketing Manager -> gtm-engineer",
      "QA Tester -> ai-trainer",
      "Producer -> ai-product-manager",
      "Concept Artist -> graphic-designer",
      "Recruiter -> ai-trainer",
      "Copywriter -> content-manager",
      "Support Lead -> support-operations-specialist",
      "Financial Analyst -> financial-systems-analyst",
      "Account Executive -> solutions-engineer",
      "Project Manager -> ai-specialist",
      "HR Business Partner -> ai-enablement-manager",
    ]);
    const slugs = REMAPPED_ROUTES.map((route) => route.slug);
    expect(slugs).toContain("growth-marketing-manager-to-go-to-market-engineer");
    expect(slugs).toContain("qa-tester-to-ai-trainer");
    expect(slugs).toContain("account-executive-to-sales-engineer");
  });

  test("every destination is a live, offerable family with a posted title and a dated count", () => {
    for (const route of REMAPPED_ROUTES) {
      expect(LIVE_FAMILY_IDS, route.slug).toContain(route.toTitleId);
      const family = getFamily(route.toTitleId);
      expect(family && isOfferable(family), route.slug).toBe(true);
      expect(getCareerMapTitle(route.toTitleId)?.retired, route.slug).toBeFalsy();
      // REMAPPED_UNKNOWN_TITLE is unreachable for every route.
      expect(() => getRemappedDestination(route), route.slug).not.toThrow();
      const role = getRemappedDestinationRole(route);
      expect(role.postedTitle, route.slug).toBe(family ? displayHeadline(family) : null);
      expect(role.count?.label, route.slug).toMatch(/US postings had this title in the last 30 days \(checked /);
      expect(role.retired, route.slug).toBe(false);
    }
  });

  test("every toTitleId is in the career map catalog", () => {
    for (const route of REMAPPED_ROUTES) {
      expect(CAREER_MAP_TITLE_IDS, route.slug).toContain(route.toTitleId);
    }
  });

  test("slugs are unique and follow <from>-to-<to> in kebab case", () => {
    const slugs = REMAPPED_ROUTES.map((route) => route.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const route of REMAPPED_ROUTES) {
      expect(route.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(route.slug).toBe(`${slugify(route.fromTitle)}-to-${slugify(getRemappedDestinationRole(route).postedTitle)}`);
    }
  });

  test("five routes were live at launch with staggered dates, Marketing Manager newest; later routes publish on Mondays", () => {
    for (const route of REMAPPED_ROUTES) expect(route.publishAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const published = REMAPPED_ROUTES.slice(0, 5);
    const later = REMAPPED_ROUTES.slice(5);
    for (const route of published) expect(route.publishAt <= "2026-11-25", route.slug).toBe(true);
    expect(new Set(published.map((route) => route.publishAt)).size).toBe(5);
    expect(published[0].slug).toBe("growth-marketing-manager-to-go-to-market-engineer");
    for (let i = 1; i < published.length; i += 1) expect(published[i].publishAt < published[i - 1].publishAt).toBe(true);
    expect(later[0].slug).toBe("copywriter-to-content-manager");
    expect(later[0].publishAt).toBe("2026-11-30");
    for (const route of later) {
      expect(route.publishAt > "2026-11-25", route.slug).toBe(true);
      expect(new Date(`${route.publishAt}T00:00:00Z`).getUTCDay(), route.slug).toBe(1);
    }
  });

  test("content limits: 4 translations, 2-3 gaps, 4-6 steps, 2-3 watch-outs, non-empty copy", () => {
    for (const route of REMAPPED_ROUTES) {
      expect(route.translations, route.slug).toHaveLength(4);
      expect(route.gaps.length, route.slug).toBeGreaterThanOrEqual(2);
      expect(route.gaps.length, route.slug).toBeLessThanOrEqual(3);
      expect(route.firstProject.steps.length, route.slug).toBeGreaterThanOrEqual(4);
      expect(route.firstProject.steps.length, route.slug).toBeLessThanOrEqual(6);
      expect(route.watchOuts.length, route.slug).toBeGreaterThanOrEqual(2);
      expect(route.watchOuts.length, route.slug).toBeLessThanOrEqual(3);
      for (const text of allCopy(route)) expect(text.trim().length, route.slug).toBeGreaterThan(1);
      expect(route.intro.length).toBeLessThanOrEqual(420);
    }
  });

  test("copy has no banned words, percentages, money figures, emoji or em-dashes", () => {
    const banned = /\b(unlock\w*|seamless\w*|supercharg\w*|game[- ]?changer\w*|revolutioni[sz]\w*|skyrocket\w*|guaranteed job|land your dream)\b/i;
    for (const route of REMAPPED_ROUTES) {
      for (const text of allCopy(route)) {
        expect(text, route.slug).not.toMatch(banned);
        expect(text, route.slug).not.toMatch(/\d\s*%/);
        expect(text, route.slug).not.toMatch(/\$\s*\d|\d\s*\$/);
        expect(text, route.slug).not.toMatch(/\p{Extended_Pictographic}/u);
        expect(text, route.slug).not.toContain("—");
        expect(text, route.slug).not.toMatch(/\b(salary|salaries|six figures)\b/i);
      }
    }
  });

  test("nearby stops are live catalog titles on the destination's line", () => {
    for (const route of REMAPPED_ROUTES) {
      const destination = getCareerMapTitle(route.toTitleId);
      const stops = getRemappedNearbyStops(route);
      // The creative line has only two live families, so the concept-artist route has one stop.
      expect(stops.length, route.slug).toBe(route.slug === "concept-artist-to-graphic-designer" ? 1 : 2);
      for (const stop of stops) {
        expect(stop.line).toBe(destination?.line);
        expect(stop.id).not.toBe(route.toTitleId);
        expect(stop.retired, stop.id).toBeFalsy();
        expect(LIVE_FAMILY_IDS).toContain(stop.id);
      }
    }
  });

  test("describe and format helpers", () => {
    const route = REMAPPED_ROUTES[1];
    expect(describeRemappedRoute(route)).toContain("QA Tester to AI Trainer");
    expect(formatRemappedDate("2026-11-23")).toBe("November 23, 2026");
  });
});

describe("publishing schedule", () => {
  test("listRemappedRoutes hides future routes and sorts newest first", () => {
    const live = listRemappedRoutes(LAUNCH);
    expect(live).toHaveLength(5);
    expect(live[0].slug).toBe("growth-marketing-manager-to-go-to-market-engineer");
    for (let i = 1; i < live.length; i += 1) expect(live[i].publishAt <= live[i - 1].publishAt).toBe(true);
    expect(live.map((route) => route.slug)).not.toContain("copywriter-to-content-manager");
  });

  test("a scheduled route appears on its date and not a moment before", () => {
    const slug = "copywriter-to-content-manager";
    expect(getRemappedRoute(slug, new Date("2026-11-29T23:59:59Z"))).toBeNull();
    expect(listRemappedRoutes(new Date("2026-11-29T23:59:59Z")).map((route) => route.slug)).not.toContain(slug);
    expect(getRemappedRoute(slug, new Date("2026-11-30T00:00:00Z"))?.slug).toBe(slug);
    const onDay = listRemappedRoutes(new Date("2026-11-30T09:00:00Z"));
    expect(onDay).toHaveLength(6);
    expect(onDay[0].slug).toBe(slug);
  });

  test("everything is live after the last Monday; unknown slugs are null", () => {
    expect(listRemappedRoutes(new Date("2027-01-04T00:00:00Z"))).toHaveLength(11);
    expect(listRemappedRoutes(new Date("2026-12-07T12:00:00Z"))).toHaveLength(10);
    expect(getRemappedRoute("support-lead-to-support-operations-specialist", LAUNCH)).toBeNull();
    expect(getRemappedRoute("not-a-route", LAUNCH)).toBeNull();
    expect(getRemappedRoute("qa-tester-to-model-evaluator", LAUNCH)).toBeNull();
    expect(getRemappedRoute("qa-tester-to-ai-trainer", LAUNCH)?.toTitleId).toBe("ai-trainer");
  });

  test("related routes are published, exclude the current one, and prefer the same line", () => {
    const route = getRemappedRoute("qa-tester-to-ai-trainer", LAUNCH);
    expect(route).not.toBeNull();
    const related = getRelatedRemappedRoutes(route!, LAUNCH, 3);
    expect(related).toHaveLength(3);
    expect(related.map((entry) => entry.slug)).not.toContain(route!.slug);
    const live = new Set(listRemappedRoutes(LAUNCH).map((entry) => entry.slug));
    for (const entry of related) expect(live.has(entry.slug)).toBe(true);
    expect(getCareerMapTitle(related[0].toTitleId)?.line).toBe("evals");
  });
});

describe("links from guides to Remapped routes", () => {
  const DEC_9 = new Date("2026-12-09T12:00:00Z");

  test("only live routes are linkable; other hrefs are untouched", () => {
    expect(isLinkableRemappedHref("/remapped/qa-tester-to-ai-trainer", DEC_9)).toBe(true);
    expect(isLinkableRemappedHref("/remapped/support-lead-to-support-operations-specialist", DEC_9)).toBe(false);
    expect(isLinkableRemappedHref("/remapped/support-lead-to-support-operations-specialist", new Date("2027-01-04T00:00:00Z"))).toBe(true);
    expect(isLinkableRemappedHref("/remapped/qa-tester-to-model-evaluator", DEC_9)).toBe(false);
    expect(isLinkableRemappedHref("/remapped/not-a-route", DEC_9)).toBe(false);
    expect(isLinkableRemappedHref("/remapped", DEC_9)).toBe(true);
    expect(isLinkableRemappedHref("/map", DEC_9)).toBe(true);
    expect(isLinkableRemappedHref("https://example.com/remapped/x", DEC_9)).toBe(true);
  });

  test("every /remapped link in the guides names a route that exists", () => {
    const slugs = new Set(REMAPPED_ROUTES.map((route) => route.slug));
    const text = JSON.stringify(aiCareerGuideArticles);
    const linked = [...text.matchAll(/\(\/remapped\/([a-z0-9-]+)\)/g)].map((match) => match[1]);
    expect(linked.length).toBeGreaterThan(0);
    for (const slug of linked) expect(slugs.has(slug), slug).toBe(true);
  });
});

describe("retired Remapped slugs", () => {
  const OLD_SLUGS = [
    "qa-tester-to-model-evaluator",
    "game-designer-to-ai-environment-designer",
    "concept-artist-to-ai-art-director",
    "copywriter-to-ai-content-strategist",
    "community-manager-to-ai-community-lead",
    "support-lead-to-ai-support-operations-lead",
    "brand-designer-to-generative-brand-designer",
    "product-manager-to-agent-operations-lead",
    "paralegal-to-legal-ai-operations-specialist",
    "financial-analyst-to-finance-automation-analyst",
    "account-executive-to-ai-sales-engineer",
    "project-manager-to-ai-operations-lead",
    "hr-business-partner-to-ai-enablement-lead",
    // 2026-12-11: renamed to match the catalog's listed background.
    "marketing-manager-to-go-to-market-engineer",
  ];

  test("every old slug redirects permanently to a published route or to /remapped", async () => {
    expect(REMAPPED_REDIRECTS.map((entry) => entry.from).sort()).toEqual([...OLD_SLUGS].sort());
    const current = new Set(REMAPPED_ROUTES.map((route) => route.slug));
    for (const { from, to } of REMAPPED_REDIRECTS) {
      expect(current.has(from), from).toBe(false);
      if (to === "/remapped") continue;
      const route = /^\/remapped\/([a-z0-9-]+)$/.exec(to);
      expect(route, to).not.toBeNull();
      expect(current.has(route![1]!), to).toBe(true);
    }

    const { default: config } = await import("../../apps/web/next.config");
    const redirects = await config.redirects!();
    for (const { from, to } of REMAPPED_REDIRECTS) {
      expect(redirects, from).toContainEqual(expect.objectContaining({ source: `/remapped/${from}`, destination: to, permanent: true }));
    }
    // The config holds no other /remapped redirect, so nothing points at a slug that no longer exists.
    expect(redirects.filter((entry) => entry.source.startsWith("/remapped/"))).toHaveLength(REMAPPED_REDIRECTS.length);
  });

  test("the five dropped routes ended at coined titles, so none is restored; each goes where its old destination now lives", () => {
    const dropped: Record<string, { oldTitleId: string; to: string }> = {
      "game-designer-to-ai-environment-designer": { oldTitleId: "ai-environment-designer", to: "/remapped/qa-tester-to-ai-trainer" },
      "community-manager-to-ai-community-lead": { oldTitleId: "ai-community-lead", to: "/remapped/hr-business-partner-to-ai-enablement-manager" },
      "brand-designer-to-generative-brand-designer": { oldTitleId: "generative-brand-designer", to: "/remapped/concept-artist-to-graphic-designer" },
      "paralegal-to-legal-ai-operations-specialist": { oldTitleId: "legal-ai-ops-specialist", to: "/remapped" },
      "product-manager-to-agent-operations-lead": { oldTitleId: "agent-ops-lead", to: "/remapped/project-manager-to-ai-specialist" },
    };
    const byFrom = new Map(REMAPPED_REDIRECTS.map((entry) => [entry.from, entry.to]));
    for (const [slug, { oldTitleId, to }] of Object.entries(dropped)) {
      const old = getCareerMapTitle(oldTitleId);
      // Not a real catalog title: the id is kept only so old maps still render.
      expect(old?.retired, oldTitleId).toBe(true);
      expect(byFrom.get(slug), slug).toBe(to);
      if (to === "/remapped") {
        // No published route ends at the job the old id resolves to.
        expect(REMAPPED_ROUTES.some((route) => getCareerMapTitle(route.toTitleId)?.familyId === old!.familyId)).toBe(false);
        continue;
      }
      const target = REMAPPED_ROUTES.find((route) => `/remapped/${route.slug}` === to)!;
      // The target route ends at the job the old destination now resolves to.
      expect(getCareerMapTitle(target.toTitleId)?.familyId, slug).toBe(old!.familyId);
      // And it is public already, so the redirect lands on a page today.
      expect(getRemappedRoute(target.slug, new Date("2026-12-10T12:00:00Z")), slug).not.toBeNull();
    }
  });

});
