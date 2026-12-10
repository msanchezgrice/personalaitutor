import { describe, expect, test } from "vitest";
import {
  CAREER_FIELDS,
  CAREER_ROLE_FAMILIES,
  buildJobSearchLinks,
  familiesByField,
  findFamilyByTitle,
  formatPostingCount,
  getFamily,
  getTitleCount,
  isOfferable,
  isThin,
  postedTitles,
  relatedFamilies,
} from "../../packages/shared/src/career-catalog";

describe("getTitleCount", () => {
  test("reads the snapshot case-insensitively, with its date", () => {
    expect(getTitleCount("AI Trainer")).toEqual({ count: 1356, checkedAt: "2026-12-10" });
    expect(getTitleCount("ai trainer")).toEqual({ count: 1356, checkedAt: "2026-12-10" });
    expect(getTitleCount("  AI   TRAINER ")).toEqual({ count: 1356, checkedAt: "2026-12-10" });
    expect(getTitleCount("Chief Vibes Officer")).toBeNull();
    expect(getTitleCount("")).toBeNull();
  });
});

describe("postedTitles", () => {
  test("headline first, then the other strings by count, each with its count", () => {
    const entries = postedTitles(getFamily("ai-trainer")!);
    expect(entries[0]).toEqual({ title: "AI Trainer", count: 1356, isHeadline: true });
    expect(entries.slice(1).map((entry) => entry.title)).toEqual(["AI Data Trainer", "Data Annotator", "AI Evaluator", "AI Evaluation Specialist", "AI Tutor"]);
    const counts = entries.slice(1).map((entry) => entry.count);
    expect([...counts].sort((a, b) => b - a)).toEqual(counts);
  });

  test("the headline stays first even when another string has more postings", () => {
    const entries = postedTitles(getFamily("account-executive")!);
    expect(entries[0]!.title).toBe("Account Executive");
    expect(entries[1]!.title).toBe("Sales Representative"); // 13,430 > 7,472
  });

  test("respects a custom minimum", () => {
    const entries = postedTitles(getFamily("ai-trainer")!, { min: 50 });
    expect(entries.map((entry) => entry.title)).toEqual(["AI Trainer", "AI Data Trainer"]);
  });
});

describe("isThin / isOfferable", () => {
  test("thin is a headline with 25-99 postings, offerable is 25 or more", () => {
    const thin = getFamily("emergency-management-specialist")!; // 27
    expect(isThin(thin)).toBe(true);
    expect(isOfferable(thin)).toBe(true);
    const wide = getFamily("product-manager")!;
    expect(isThin(wide)).toBe(false);
    expect(isOfferable(wide)).toBe(true);
    // An uncounted headline alone is not offerable; with a posted string of 25+ the family still is.
    const fake = { ...wide, headline: "Chief Vibes Officer", alsoPostedAs: [] };
    expect(isOfferable(fake)).toBe(false);
    expect(isThin(fake)).toBe(false);
  });
});

describe("formatPostingCount", () => {
  test("honest label with thousands separators, the word About and the check date", () => {
    const result = formatPostingCount("AI Trainer");
    expect(result).toMatchObject({ count: 1356, checkedAt: "2026-12-10" });
    expect(result!.label).toBe("About 1,356 US postings had this title in the last 30 days (checked Dec 10, 2026)");
  });

  test("small counts, case-insensitive lookup, unknown titles", () => {
    expect(formatPostingCount("emergency management specialist")!.label).toBe(
      "About 27 US postings had this title in the last 30 days (checked Dec 10, 2026)",
    );
    expect(formatPostingCount("Sales Representative")!.label).toContain("About 13,430 US postings");
    expect(formatPostingCount("Chief Vibes Officer")).toBeNull();
  });

  test("never uses the words open jobs or demand", () => {
    for (const family of CAREER_ROLE_FAMILIES) {
      const label = formatPostingCount(family.headline)!.label.toLowerCase();
      expect(label).not.toMatch(/open jobs|demand|openings/);
    }
  });

  test("reports the snapshot age when now is given", () => {
    expect(formatPostingCount("AI Trainer", { now: new Date("2026-12-24T12:00:00Z") })!.ageDays).toBe(14);
    expect(formatPostingCount("AI Trainer")!.ageDays).toBeNull();
  });
});

describe("findFamilyByTitle", () => {
  test("level words are stripped: Senior and Sr. Product Manager are product-manager", () => {
    expect(findFamilyByTitle("Senior Product Manager")).toMatchObject({ family: { id: "product-manager" }, matched: "Senior Product Manager" });
    expect(findFamilyByTitle("Sr. Product Manager")).toMatchObject({ family: { id: "product-manager" }, matched: "Senior Product Manager" });
    expect(findFamilyByTitle("Product Manager II")).toMatchObject({ family: { id: "product-manager" }, matched: "Product Manager" });
    expect(findFamilyByTitle("lead product manager")?.family.id).toBe("product-manager");
    expect(findFamilyByTitle("Jr. Accountant")).toMatchObject({ family: { id: "accountant" }, matched: "Accountant" });
  });

  test("Product Manager is never mapped to ai-product-manager", () => {
    expect(findFamilyByTitle("Product Manager")).toMatchObject({ family: { id: "product-manager" }, matched: "Product Manager" });
    expect(findFamilyByTitle("AI Product Manager")).toMatchObject({ family: { id: "ai-product-manager" }, matched: "AI Product Manager" });
  });

  test("posted-as strings match and report which string matched", () => {
    expect(findFamilyByTitle("Performance Marketing Manager")).toMatchObject({
      family: { id: "digital-marketing-manager" },
      matched: "Performance Marketing Manager",
    });
    expect(findFamilyByTitle("performance marketing manager!")?.matched).toBe("Performance Marketing Manager");
  });

  test("punctuation, & versus and, hyphens", () => {
    expect(findFamilyByTitle("Environmental Health & Safety Specialist")?.family.id).toBe("ehs-specialist");
    expect(findFamilyByTitle("FP and A Analyst")).toMatchObject({ family: { id: "financial-analyst" }, matched: "FP&A Analyst" });
    expect(findFamilyByTitle("Ecommerce Manager")).toMatchObject({ family: { id: "ecommerce-manager" }, matched: "E-commerce Manager" });
    expect(findFamilyByTitle("Maintenance Planner / Scheduler")?.matched).toBe("Maintenance Planner/Scheduler");
  });

  test("returns the count of the matched string and null for unknown titles", () => {
    expect(findFamilyByTitle("Sales Representative")).toEqual({
      family: getFamily("account-executive"),
      matched: "Sales Representative",
      count: 13430,
    });
    expect(findFamilyByTitle("Chief Vibes Officer")).toBeNull();
    expect(findFamilyByTitle("")).toBeNull();
    expect(findFamilyByTitle("Senior")).toBeNull();
  });

  test("every headline and posted string finds its own family", () => {
    for (const family of CAREER_ROLE_FAMILIES) {
      for (const title of [family.headline, ...family.alsoPostedAs]) {
        const found = findFamilyByTitle(title);
        expect(found?.family.id, title).toBe(family.id);
      }
    }
  });
});

describe("buildJobSearchLinks", () => {
  test("exact quoted title, last 30 days on LinkedIn", () => {
    expect(buildJobSearchLinks("AI Trainer")).toEqual({
      linkedin: "https://www.linkedin.com/jobs/search/?keywords=%22AI%20Trainer%22&f_TPR=r2592000",
      indeed: "https://www.indeed.com/jobs?q=title%3A%28%22AI%20Trainer%22%29",
      google: "https://www.google.com/search?q=%22AI+Trainer%22+jobs",
    });
  });

  test("location is added to each board", () => {
    expect(buildJobSearchLinks("AI Trainer", { location: "Austin, TX" })).toEqual({
      linkedin: "https://www.linkedin.com/jobs/search/?keywords=%22AI%20Trainer%22&f_TPR=r2592000&location=Austin%2C%20TX",
      indeed: "https://www.indeed.com/jobs?q=title%3A%28%22AI%20Trainer%22%29&l=Austin%2C%20TX",
      google: "https://www.google.com/search?q=%22AI+Trainer%22+jobs+near+Austin%2C+TX",
    });
    expect(buildJobSearchLinks("AI Trainer", { location: "   " })).toEqual(buildJobSearchLinks("AI Trainer"));
  });

  test("encodes &, /, + and parentheses so they cannot break the query", () => {
    const links = buildJobSearchLinks("FP&A Analyst");
    expect(links.linkedin).toContain("keywords=%22FP%26A%20Analyst%22&f_TPR");
    expect(links.indeed).toBe("https://www.indeed.com/jobs?q=title%3A%28%22FP%26A%20Analyst%22%29");
    expect(links.google).toBe("https://www.google.com/search?q=%22FP%26A+Analyst%22+jobs");

    expect(buildJobSearchLinks("Maintenance Planner/Scheduler").linkedin).toContain("%22Maintenance%20Planner%2FScheduler%22");
    expect(buildJobSearchLinks("C++ Developer").google).toBe("https://www.google.com/search?q=%22C%2B%2B+Developer%22+jobs");
    expect(buildJobSearchLinks("Engineer (Night Shift)").indeed).toBe("https://www.indeed.com/jobs?q=title%3A%28%22Engineer%20%28Night%20Shift%29%22%29");
    expect(buildJobSearchLinks("Analyst", { location: "Tulsa & OKC" }).indeed).toContain("&l=Tulsa%20%26%20OKC");

    for (const url of Object.values(buildJobSearchLinks("R&D / QA+Ops 'Lead'!", { location: "New York?" }))) {
      const parsed = new URL(url);
      const query = parsed.searchParams.get("keywords") ?? parsed.searchParams.get("q")!;
      expect(query).toContain("R&D / QA+Ops 'Lead'!");
      expect([...parsed.searchParams.keys()].every((key) => ["keywords", "f_TPR", "location", "q", "l"].includes(key))).toBe(true);
    }
  });

  test("collapses whitespace in the title", () => {
    expect(buildJobSearchLinks("  AI   Trainer ").linkedin).toBe(buildJobSearchLinks("AI Trainer").linkedin);
  });
});

describe("familiesByField / relatedFamilies", () => {
  test("groups every family under its field, in field order", () => {
    const groups = familiesByField();
    expect(groups.map((group) => group.field)).toEqual(CAREER_FIELDS.map((field) => field.id));
    expect(groups.flatMap((group) => group.families).length).toBe(CAREER_ROLE_FAMILIES.length);
    for (const group of groups) {
      expect(group.label.length).toBeGreaterThan(1);
      for (const family of group.families) expect(family.field).toBe(group.field);
    }
  });

  test("related: base family, families built on this one, then the same field", () => {
    const aiPm = relatedFamilies(getFamily("ai-product-manager")!);
    expect(aiPm[0]!.id).toBe("product-manager");
    expect(aiPm.map((family) => family.id)).not.toContain("ai-product-manager");
    expect(aiPm.map((family) => family.id)).toContain("ai-trainer");

    const pm = relatedFamilies(getFamily("product-manager")!).map((family) => family.id);
    expect(pm[0]).toBe("ai-product-manager");
    expect(pm).toContain("product-analyst");
    expect(new Set(pm).size).toBe(pm.length);
  });
});

describe("live count overlay", () => {
  test("a newer count replaces the snapshot and bad rows are ignored", async () => {
    const catalog = await import("../../packages/shared/src/career-catalog");
    catalog.clearTitleCountOverlay();
    const before = catalog.getTitleCount("AI Trainer");
    expect(before).not.toBeNull();
    const applied = catalog.applyTitleCountOverlay([
      { title: "ai trainer", count: 1500, checkedAt: "2026-12-17T10:00:00Z" },
      { title: "AI Trainer", count: -4, checkedAt: "2026-12-18" },
      { title: "AI Trainer", count: 12.5, checkedAt: "2026-12-18" },
      { title: "", count: 3, checkedAt: "2026-12-18" },
      { title: "AI Tutor", count: 7, checkedAt: "soon" },
    ]);
    expect(applied).toBe(1);
    expect(catalog.getTitleCount("AI Trainer")).toEqual({ count: 1500, checkedAt: "2026-12-17" });
    expect(catalog.formatPostingCount("AI Trainer")?.label).toContain("1,500");
    catalog.clearTitleCountOverlay();
    expect(catalog.getTitleCount("AI Trainer")).toEqual(before);
  });
});

describe("displayHeadline", () => {
  test("falls back to the family's best posted string when the headline drops under 25, and to null when none qualifies", async () => {
    const catalog = await import("../../packages/shared/src/career-catalog");
    catalog.clearTitleCountOverlay();
    const family = catalog.getFamily("ai-trainer")!;
    expect(catalog.displayHeadline(family)).toBe("AI Trainer");
    catalog.applyTitleCountOverlay([{ title: "AI Trainer", count: 12, checkedAt: "2026-12-20" }]);
    const fallback = catalog.displayHeadline(family);
    expect(fallback).not.toBe("AI Trainer");
    expect(family.alsoPostedAs).toContain(fallback);
    expect(catalog.isOfferable(family)).toBe(true);
    catalog.applyTitleCountOverlay(
      [family.headline, ...family.alsoPostedAs].map((title) => ({ title, count: 3, checkedAt: "2026-12-20" })),
    );
    expect(catalog.displayHeadline(family)).toBeNull();
    expect(catalog.isOfferable(family)).toBe(false);
    catalog.clearTitleCountOverlay();
  });
});
