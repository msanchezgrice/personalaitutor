import { describe, expect, test } from "vitest";
import { CAREER_ROLE_FAMILIES, LIVE_FAMILY_IDS, findFamilyByTitle, getTitleCount, isOfferable } from "@aitutor/shared";
import {
  TITLE_INPUT_MAX,
  buildJobSearchView,
  familyTitle,
  jobSearchOptions,
  liveFamilies,
  normalizeTitleInput,
  postedCountViews,
  translateJobTitle,
} from "@/lib/career-catalog/pages";

describe("job-title translator", () => {
  test("empty or punctuation-only input asks for a title", () => {
    expect(translateJobTitle("")).toEqual({ kind: "empty" });
    expect(translateJobTitle("   ")).toEqual({ kind: "empty" });
    expect(translateJobTitle("--- !!")).toEqual({ kind: "empty" });
    expect(translateJobTitle(undefined)).toEqual({ kind: "empty" });
    expect(translateJobTitle(["", "x"])).toEqual({ kind: "empty" });
  });

  test("input is capped and control characters removed", () => {
    expect(normalizeTitleInput("a".repeat(500))).toHaveLength(TITLE_INPUT_MAX);
    expect(normalizeTitleInput(" Product\u0000 Manager\n")).toBe("Product Manager");
  });

  test("an exact posted title is 'still posted as' with its count and the other strings", () => {
    const result = translateJobTitle("product manager");
    expect(result.kind).toBe("match");
    if (result.kind !== "match") return;
    expect(result.relation).toBe("still-posted");
    expect(result.family.id).toBe("product-manager");
    expect(result.matched?.title).toBe("Product Manager");
    expect(result.matched?.count).toBe(getTitleCount("Product Manager")!.count);
    expect(result.others.map((view) => view.title)).not.toContain("Product Manager");
    expect(result.others.every((view) => view.count >= 10)).toBe(true);
    expect(result.searches[0]?.title).toBe("Product Manager");
    expect(result.searches.length).toBeLessThanOrEqual(4);
  });

  test("Sr. is folded to Senior and stays an exact match", () => {
    const result = translateJobTitle("Sr. Product Manager");
    expect(result.kind).toBe("match");
    if (result.kind !== "match") return;
    expect(result.relation).toBe("still-posted");
    expect(result.matched?.title).toBe("Senior Product Manager");
  });

  test("a level word that is not a posted string matches the base title", () => {
    const result = translateJobTitle("Lead Product Manager II");
    expect(result.kind).toBe("match");
    if (result.kind !== "match") return;
    expect(result.relation).toBe("level-removed");
    expect(result.family.id).toBe("product-manager");
    expect(result.matched?.title).toBe("Product Manager");
  });

  test("a catalog string under 10 postings is not shown; the job is shown under its other titles", () => {
    const rare = CAREER_ROLE_FAMILIES.filter(isOfferable)
      .flatMap((family) => family.alsoPostedAs.map((title) => ({ family, title })))
      .find(({ family, title }) => (getTitleCount(title)?.count ?? 0) < 10 && findFamilyByTitle(title)?.matched === title && findFamilyByTitle(title)?.family.id === family.id);
    expect(rare).toBeTruthy();
    const result = translateJobTitle(rare!.title);
    expect(result.kind).toBe("match");
    if (result.kind !== "match") return;
    expect(result.relation).toBe("now-posted");
    expect(result.matched).toBeNull();
    expect(result.others.map((view) => view.title)).not.toContain(rare!.title);
    expect(result.others[0]?.title).toBe(familyTitle(rare!.family));
    expect(result.searches.map((search) => search.title)).not.toContain(rare!.title);
  });

  test("no exact match returns up to five closest families as a keyword match", () => {
    const result = translateJobTitle("Spreadsheet wizard who does payroll and invoices");
    expect(result.kind).toBe("closest");
    if (result.kind !== "closest") return;
    expect(result.families.length).toBeGreaterThan(0);
    expect(result.families.length).toBeLessThanOrEqual(5);
    for (const family of result.families) {
      expect(LIVE_FAMILY_IDS).toContain(family.id);
      expect(family.postedAs.length).toBeGreaterThan(0);
    }
  });

  test("nothing in the catalog returns 'none'", () => {
    expect(translateJobTitle("Zzyzx Qwfp")).toEqual({ kind: "none", typed: "Zzyzx Qwfp" });
  });
});

describe("job search by role family", () => {
  test("options group every offerable family by field", () => {
    const groups = jobSearchOptions();
    const ids = groups.flatMap((group) => group.options.map((option) => option.id));
    expect(ids.sort()).toEqual(liveFamilies().map((family) => family.id).sort());
    expect(groups.every((group) => group.options.length > 0 && group.label.length > 0)).toBe(true);
  });

  test("a selected family gets exact-title links per posted string, the OR string and counts", () => {
    const view = buildJobSearchView("store-manager", " Columbus, OH ");
    expect(view).not.toBeNull();
    expect(view!.family.url).toBe("/roles/store-manager");
    expect(view!.search.location).toBe("Columbus, OH");
    const family = CAREER_ROLE_FAMILIES.find((item) => item.id === "store-manager")!;
    expect(view!.search.titles.map((entry) => entry.title)).toEqual(postedCountViews(family).map((item) => item.title));
    expect(view!.search.indeedAnyTitle?.query.startsWith("(title:")).toBe(true);
    expect(view!.postedAs.every((item) => item.label.includes("checked"))).toBe(true);
  });

  test("unknown or missing ids give no selection; retired ids resolve", () => {
    expect(buildJobSearchView(undefined, "")).toBeNull();
    expect(buildJobSearchView("nope", "")).toBeNull();
    const retired = CAREER_ROLE_FAMILIES.flatMap((family) => family.legacyIds.filter((id) => !LIVE_FAMILY_IDS.includes(id)).map((id) => ({ id, family })))[0]!;
    expect(buildJobSearchView(retired.id, "")?.family.id).toBe(retired.family.id);
  });
});
