import { describe, expect, test } from "vitest";

import { LANDING_FEATURES } from "@/components/landing/landing-content";
import { buildRolesIndex } from "@/lib/career-catalog/pages";

describe("landing copy: job-title catalog size", () => {
  test("the hardcoded family count on the home page matches what /roles, /tools and /mcp compute", () => {
    const rolesItem = LANDING_FEATURES.free.items.find((item) => item.href === "/roles");
    expect(rolesItem, "the /roles feature item").toBeTruthy();
    const match = /(\d[\d,]*) job families/.exec(rolesItem!.body);
    expect(match, rolesItem!.body).not.toBeNull();
    const stated = Number(match![1]!.replace(/,/g, ""));
    expect(stated).toBe(buildRolesIndex().familyCount);
  });
});
