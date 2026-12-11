import { describe, expect, test } from "vitest";
import { HEADLINE_MIN_POSTINGS, getTitleCount, normalizeTitle, resolveFamilyId } from "@aitutor/shared";
import { REMAPPED_ROUTES, getRemappedDestinationRole } from "@/lib/remapped/routes";

/**
 * Every /remapped route should be backed by the career catalog: its new title
 * is a catalog title at or above the headline floor (25 US postings, last 30
 * days, in the snapshot), and its old title is one of that family's listed
 * source backgrounds.
 *
 * KNOWN_UNLISTED_SOURCES are the routes that fail the second rule today
 * (checked 2026-12-11). They are listed for the owner to decide on, not
 * skipped: when one is fixed it must come off this list (the test fails if a
 * listed route starts passing), and a new route may not join it.
 *
 * What "listed" means: sourceBackgrounds were written by model agents when the
 * catalog was built (2026-12-10, editorial judgment), not taken from postings.
 * A listed background is a catalog claim, not evidence that postings for the
 * new title ask for the old one. No posting sample was checked for these
 * routes (2026-12-11: no data-source access), so every route here, listed or
 * not, is unverified against postings.
 */
const KNOWN_UNLISTED_SOURCES: Record<string, string> = {
  "producer-to-ai-product-manager": "Producer is not a listed background for AI Product Manager",
  "concept-artist-to-graphic-designer": "Concept Artist is not a listed background for Graphic Designer",
  "recruiter-to-ai-trainer": "Recruiter is not a listed background for AI Trainer",
  "copywriter-to-content-manager": "Copywriter is not a listed background for Content Manager (it is one of its posted-as titles)",
  "support-lead-to-support-operations-specialist": "Support Lead is not a listed background for Support Operations Specialist",
  "account-executive-to-sales-engineer": "Account Executive is not a listed background for Sales Engineer",
  "project-manager-to-ai-specialist": "Project Manager is not a listed background for AI Specialist",
  "hr-business-partner-to-ai-enablement-manager": "HR Business Partner is not a listed background for AI Enablement Manager",
};

function backing(route: (typeof REMAPPED_ROUTES)[number]) {
  const family = resolveFamilyId(route.toTitleId)?.family ?? null;
  const posted = getRemappedDestinationRole(route).postedTitle;
  const count = getTitleCount(posted)?.count ?? 0;
  const listed = family ? family.sourceBackgrounds.some((source) => normalizeTitle(source) === normalizeTitle(route.fromTitle)) : false;
  return { family, posted, count, listed };
}

describe("/remapped routes are backed by the career catalog", () => {
  test("every new title is a catalog title at or above the headline floor", () => {
    for (const route of REMAPPED_ROUTES) {
      const { family, count } = backing(route);
      expect(family, route.slug).not.toBeNull();
      expect(count, route.slug).toBeGreaterThanOrEqual(HEADLINE_MIN_POSTINGS);
    }
  });

  test("every old title is a listed source background, except the known list", () => {
    const unlisted = REMAPPED_ROUTES.filter((route) => !backing(route).listed).map((route) => route.slug).sort();
    expect(unlisted).toEqual(Object.keys(KNOWN_UNLISTED_SOURCES).sort());
  });

  test("the Go-to-Market Engineer route starts from Growth Marketing Manager", () => {
    const route = REMAPPED_ROUTES.find((entry) => entry.toTitleId === "gtm-engineer")!;
    expect(route.fromTitle).toBe("Growth Marketing Manager");
    expect(backing(route).listed).toBe(true);
  });
});
