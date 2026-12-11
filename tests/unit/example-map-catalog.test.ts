import { describe, expect, test } from "vitest";
import { EXAMPLE_CAREER_MAP, HEADLINE_MIN_POSTINGS, POSTED_AS_MIN_POSTINGS, describeCareerMapRole, getFamily, getTitleCount, normalizeTitle } from "@aitutor/shared";
import { LANDING_EXAMPLE, LANDING_HERO, LANDING_PROOF } from "@/components/landing/landing-content";

/**
 * 2026-12-11: the home sample's top match was "Marketing Manager", the title
 * Maya already holds. Her top match is now a different posted title whose
 * catalog family lists Marketing Manager as a background; her own title stays
 * on the map as an alternate because the engine keeps the own-title family.
 */
describe("the home sample (Maya) is backed by the catalog", () => {
  const primary = describeCareerMapRole(EXAMPLE_CAREER_MAP.primary)!;

  test("top match is a different title, listed for her background, above the headline floor", () => {
    expect(primary.postedTitle).toBe("Product Marketing Manager");
    expect(primary.moveType).not.toBe("same-title");
    const family = getFamily(EXAMPLE_CAREER_MAP.primary.titleId)!;
    expect(family.sourceBackgrounds.map(normalizeTitle)).toContain(normalizeTitle("Marketing Manager"));
    expect(getTitleCount(primary.postedTitle)!.count).toBeGreaterThanOrEqual(HEADLINE_MIN_POSTINGS);
  });

  test("every title on her map is a real posted title at or above the floor", () => {
    for (const role of [EXAMPLE_CAREER_MAP.primary, ...EXAMPLE_CAREER_MAP.alternates]) {
      const described = describeCareerMapRole(role)!;
      expect(described.retired, role.titleId).toBe(false);
      expect(getTitleCount(described.postedTitle)!.count, described.postedTitle).toBeGreaterThanOrEqual(POSTED_AS_MIN_POSTINGS);
    }
    // Her own title stays on the map (engine same-title rule), as an alternate.
    expect(EXAMPLE_CAREER_MAP.alternates.map((role) => role.titleId)).toContain("marketing-manager");
  });

  test("the home page copy names the same top match and labels her fictional", () => {
    expect(LANDING_EXAMPLE.newTitle).toBe(primary.postedTitle);
    expect(LANDING_PROOF.site.headline).toBe(primary.postedTitle);
    expect(LANDING_HERO.mapCaption).toContain(primary.postedTitle);
    expect(LANDING_HERO.mapCaption).toContain("fictional");
    // No hard-coded posting counts in the sample copy.
    expect(`${LANDING_HERO.mapCaption} ${LANDING_EXAMPLE.newTitle}`).not.toMatch(/\d+ (US )?postings/);
  });
});
