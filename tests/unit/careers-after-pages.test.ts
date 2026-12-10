import { describe, expect, test } from "vitest";
import { getFamily, getTitleCount, type CareerRoleFamily } from "@aitutor/shared";
import {
  CAREERS_AFTER_MIN_FAMILIES,
  CAREERS_AFTER_ORIGINS,
  buildCareersAfterView,
  careersAfterFamilies,
  familyTitle,
  getCareersAfterOrigin,
  liveFamilies,
  originOwnFamily,
  qualifyingCareersAfterOrigins,
} from "@/lib/career-catalog/pages";

const REACH_ORDER = { open: 0, stretch: 1, advanced: 2 } as const;

function withBackgrounds(id: string, backgrounds: string[], overrides: Partial<CareerRoleFamily> = {}): CareerRoleFamily {
  return { ...getFamily(id)!, sourceBackgrounds: backgrounds, ...overrides };
}

describe("careers-after origins", () => {
  test("the ten origins from the spec plus the four frontline origins", () => {
    expect(CAREERS_AFTER_ORIGINS.map((origin) => origin.slug)).toEqual([
      "teacher",
      "customer-service-representative",
      "administrative-assistant",
      "executive-assistant",
      "accountant",
      "recruiter",
      "paralegal",
      "store-manager",
      "journalist-editor",
      "project-coordinator",
      "cashier",
      "retail-sales-associate",
      "warehouse-associate",
      "delivery-driver",
    ]);
    expect(getCareersAfterOrigin("journalist-editor")?.backgrounds).toEqual(["Journalist", "Editor"]);
  });

  test("frontline origins: the page keeps the job itself as 'staying' and lists the moves", () => {
    for (const [slug, ownId] of [
      ["cashier", "cashier"],
      ["retail-sales-associate", "retail-sales-associate"],
      ["warehouse-associate", "warehouse-associate"],
    ] as const) {
      const view = buildCareersAfterView(slug);
      expect(view, slug).not.toBeNull();
      expect(view!.own?.id, slug).toBe(ownId);
      expect(view!.entries.map((entry) => entry.family.id), slug).not.toContain(ownId);
      expect(view!.entries.length, slug).toBeGreaterThanOrEqual(CAREERS_AFTER_MIN_FAMILIES);
    }
    // Only two families list "Delivery Driver" as a background today, so no page is built yet.
    expect(careersAfterFamilies(getCareersAfterOrigin("delivery-driver")!).map((family) => family.id).sort()).toEqual(["logistics-coordinator", "warehouse-associate"]);
    expect(buildCareersAfterView("delivery-driver")).toBeNull();
  });

  test("matching is case-insensitive on exact strings, excludes the origin's own family, and orders open -> stretch -> advanced then by count", () => {
    const teacher = getCareersAfterOrigin("teacher")!;
    const families = [
      withBackgrounds("product-manager", ["teacher"], { reach: "stretch" }),
      withBackgrounds("store-manager", ["TEACHER"]),
      withBackgrounds("ai-trainer", ["Teacher"]),
      withBackgrounds("recruiter", ["Substitute Teacher"]),
      ...liveFamilies().filter((family) => !["product-manager", "store-manager", "ai-trainer", "recruiter"].includes(family.id)).map((family) => ({ ...family, sourceBackgrounds: [] })),
    ];
    const matched = careersAfterFamilies(teacher, families);
    expect(matched.map((family) => family.id)).not.toContain("recruiter");
    const own = originOwnFamily(teacher, families);
    if (own) expect(matched.map((family) => family.id)).not.toContain(own.id);
    expect(matched.map((family) => family.id).sort()).toEqual(["ai-trainer", "product-manager", "store-manager"].sort());
    for (let i = 1; i < matched.length; i += 1) {
      const a = matched[i - 1]!;
      const b = matched[i]!;
      const order = REACH_ORDER[a.reach] - REACH_ORDER[b.reach];
      expect(order).toBeLessThanOrEqual(0);
      if (order === 0) expect(getTitleCount(familyTitle(a))!.count).toBeGreaterThanOrEqual(getTitleCount(familyTitle(b))!.count);
    }
    expect(matched[matched.length - 1]?.id).toBe("product-manager");
  });

  test("a page exists only with at least three matching families", () => {
    const base = liveFamilies().map((family) => ({ ...family, sourceBackgrounds: [] as string[] }));
    const replace = (ids: string[]) => base.map((family) => (ids.includes(family.id) ? { ...family, sourceBackgrounds: ["Paralegal"] } : family));
    expect(CAREERS_AFTER_MIN_FAMILIES).toBe(3);
    expect(buildCareersAfterView("paralegal", { families: replace(["product-manager", "store-manager"]) })).toBeNull();
    const view = buildCareersAfterView("paralegal", { families: replace(["product-manager", "store-manager", "ai-trainer"]) });
    expect(view?.entries).toHaveLength(3);
    expect(qualifyingCareersAfterOrigins(replace(["product-manager", "store-manager", "ai-trainer"])).map((origin) => origin.slug)).toEqual(["paralegal"]);
    expect(buildCareersAfterView("not-an-origin")).toBeNull();
  });

  test("entries carry the count line, reach, barrier only for stretch/advanced, and at most three then -> now rows", () => {
    const families = liveFamilies().map((family) =>
      ["product-manager", "store-manager", "ai-trainer"].includes(family.id) ? { ...family, sourceBackgrounds: ["Accountant"] } : { ...family, sourceBackgrounds: [] },
    );
    const view = buildCareersAfterView("accountant", { families })!;
    expect(view).not.toBeNull();
    for (const entry of view.entries) {
      expect(entry.headline?.label).toMatch(/US postings had this title in the last 30 days \(checked /);
      expect(entry.vocabulary.length).toBeLessThanOrEqual(3);
      expect(entry.search?.links.indeed).toContain("indeed.com");
      expect(entry.family.url).toBe(`/roles/${entry.family.id}`);
      const family = getFamily(entry.family.id)!;
      if (family.reach === "open") expect(entry.barrier).toBeNull();
    }
    expect(view.own?.id).toBe("accountant");
  });

  test("qualifying origins are computed from the live catalog, and every qualifying page builds", () => {
    const qualifying = qualifyingCareersAfterOrigins();
    for (const origin of qualifying) {
      const view = buildCareersAfterView(origin.slug)!;
      expect(view.entries.length).toBeGreaterThanOrEqual(3);
      expect(JSON.stringify(view)).not.toContain("undefined");
    }
    for (const origin of CAREERS_AFTER_ORIGINS.filter((item) => !qualifying.includes(item))) {
      expect(buildCareersAfterView(origin.slug)).toBeNull();
    }
  });
});
