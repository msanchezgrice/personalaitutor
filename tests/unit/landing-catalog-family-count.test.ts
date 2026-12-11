import { describe, expect, test } from "vitest";

import { LANDING_FEATURES } from "@/components/landing/landing-content";
import { landingCatalogFacts } from "@/components/landing/landing-catalog-stat";
import { buildRolesIndex } from "@/lib/career-catalog/pages";

describe("landing copy: job-title catalog size", () => {
  test("the home page's family count is filled in when the page renders, and matches what /roles computes", () => {
    const rolesItem = LANDING_FEATURES.free.items.find((item) => item.href === "/roles");
    expect(rolesItem, "the /roles feature item").toBeTruthy();
    expect(rolesItem!.body).toContain("{families} job families");
    expect(rolesItem!.body).not.toMatch(/\d{2,} job families/);
    expect(landingCatalogFacts().families).toBe(buildRolesIndex().familyCount);
  });
});
