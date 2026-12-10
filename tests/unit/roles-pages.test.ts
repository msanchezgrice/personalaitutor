import { afterEach, describe, expect, test } from "vitest";
import {
  CAREER_ROLE_FAMILIES,
  COUNTS_SNAPSHOT,
  LIVE_FAMILY_IDS,
  applyTitleCountOverlay,
  clearTitleCountOverlay,
  displayHeadline,
  getFamily,
  getTitleCount,
  isOfferable,
  postedTitles,
  type CareerRoleFamily,
} from "@aitutor/shared";
import {
  ROLES_CSV_COLUMNS,
  buildFaqLd,
  buildFamilySearch,
  buildIndeedAnyTitleQuery,
  buildIndeedAnyTitleUrl,
  buildOccupationLd,
  buildRoleFaq,
  buildRolePageView,
  buildRolesCsv,
  buildRolesIndex,
  buildRolesJson,
  buildTitleSearches,
  countChange,
  csvEscape,
  familyTitle,
  liveFamilies,
  normalizeLocation,
  postedCountViews,
  resolveRolePage,
  rolesMethodText,
} from "@/lib/career-catalog/pages";

afterEach(() => clearTitleCountOverlay());

/** Minimal RFC 4180 parser for the round-trip check. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\r" && text[i + 1] === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i += 1;
    } else field += char;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

describe("roles index", () => {
  test("groups every offerable family by field and computes totals from the data", () => {
    const index = buildRolesIndex();
    const offerable = CAREER_ROLE_FAMILIES.filter(isOfferable);
    expect(index.familyCount).toBe(offerable.length);
    expect(index.titleCount).toBe(offerable.reduce((sum, family) => sum + postedTitles(family).length, 0));
    const ids = index.groups.flatMap((group) => group.families.map((entry) => entry.id));
    expect(ids.sort()).toEqual(offerable.map((family) => family.id).sort());
    for (const group of index.groups) {
      expect(group.families.length).toBeGreaterThan(0);
      for (const entry of group.families) {
        expect(entry.field).toBe(group.field);
        expect(entry.title).toBe(displayHeadline(getFamily(entry.id)!));
        expect(entry.url).toBe(`/roles/${entry.id}`);
        expect(entry.postedAs[0]?.isHeadline).toBe(true);
        expect(entry.postedAs[0]?.title).toBe(entry.title);
        for (const view of entry.postedAs) {
          expect(view.count).toBeGreaterThanOrEqual(10);
          expect(view.label).toMatch(/US postings/);
          expect(view.label).toMatch(/checked /);
        }
      }
    }
    expect(index.checkedAt).toBe(COUNTS_SNAPSHOT.checkedAt);
  });

  test("the method text names the source, the date and both thresholds, and never says demand or open jobs", () => {
    const text = rolesMethodText("2026-12-10");
    expect(text).toContain("Dec 10, 2026");
    expect(text).toContain("25");
    expect(text).toContain("10");
    expect(text).toContain("last 30 days");
    expect(text).toContain("Hirebase");
    expect(text).not.toMatch(/demand|open jobs|hiring/i);
  });

  test("a change is shown only with an earlier dated count", () => {
    expect(countChange({ count: 150, checkedAt: "2026-12-10" }, undefined)).toBeNull();
    expect(countChange({ count: 150, checkedAt: "2026-12-10" }, { count: 140, checkedAt: "2026-12-10" })).toBeNull();
    expect(countChange({ count: 150, checkedAt: "2026-12-10" }, { count: 140, checkedAt: "2026-12-03" })?.label).toBe("Up 10 since Dec 3, 2026 (was 140)");
    expect(countChange({ count: 1100, checkedAt: "2026-12-10" }, { count: 1250, checkedAt: "2026-12-03" })?.label).toBe("Down 150 since Dec 3, 2026 (was 1,250)");
    expect(countChange({ count: 5, checkedAt: "2026-12-10" }, { count: 5, checkedAt: "2026-12-01" })?.delta).toBe(0);

    const family = getFamily("product-manager")!;
    const title = familyTitle(family);
    const views = postedCountViews(family, { [title]: { count: 1, checkedAt: "2026-11-01" } });
    expect(views[0]?.change?.previousCount).toBe(1);
    expect(views.slice(1).every((view) => view.change === null)).toBe(true);
  });

  test("live counts from the overlay replace the snapshot everywhere", () => {
    const family = getFamily("product-manager")!;
    applyTitleCountOverlay([{ title: family.headline, count: 4321, checkedAt: "2026-12-17" }]);
    const entry = buildRolesIndex().groups.flatMap((group) => group.families).find((item) => item.id === family.id)!;
    expect(entry.postedAs[0]?.count).toBe(4321);
    expect(entry.postedAs[0]?.label).toContain("Dec 17, 2026");
    expect(entry.checkedAt).toBe("2026-12-17");
  });
});

describe("CSV", () => {
  test("escapes commas, quotes and line breaks", () => {
    expect(csvEscape("Plain")).toBe("Plain");
    expect(csvEscape(12)).toBe("12");
    expect(csvEscape("Sales, East")).toBe('"Sales, East"');
    expect(csvEscape('The "AI" Lead')).toBe('"The ""AI"" Lead"');
    expect(csvEscape("two\nlines")).toBe('"two\nlines"');
  });

  test("has the spec columns and one row per shown posted string", () => {
    const csv = buildRolesCsv();
    expect(csv.endsWith("\r\n")).toBe(true);
    const rows = parseCsv(csv);
    expect(rows[0]).toEqual([...ROLES_CSV_COLUMNS]);
    expect(rows[0]).toEqual(["title", "family_id", "family_headline", "field", "kind", "postings_30d", "counted_on", "source"]);
    const body = rows.slice(1);
    expect(body).toHaveLength(buildRolesIndex().titleCount);
    for (const row of body) {
      expect(row).toHaveLength(8);
      const [title, familyId, headline, field, kind, postings, countedOn, source] = row;
      const family = getFamily(familyId!)!;
      expect(family).toBeTruthy();
      expect(headline).toBe(familyTitle(family));
      expect(field).toBe(family.field);
      expect(kind).toBe(family.kind);
      expect(Number(postings)).toBe(getTitleCount(title!)!.count);
      expect(Number(postings)).toBeGreaterThanOrEqual(10);
      expect(countedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(source).toBe(COUNTS_SNAPSHOT.source);
    }
    // Titles with "&" or commas survive the round trip.
    const titles = new Set(body.map((row) => row[0]));
    for (const family of liveFamilies()) for (const { title } of postedTitles(family)) expect(titles.has(title)).toBe(true);
  });
});

describe("JSON", () => {
  test("has the documented shape and matches the CSV", () => {
    const json = buildRolesJson("https://www.example.com");
    expect(Object.keys(json).sort()).toEqual(["checkedAt", "families", "method", "reuse", "source"]);
    expect(json.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(json.source).toBe(COUNTS_SNAPSHOT.source);
    expect(json.reuse).toContain("https://www.example.com/roles");
    expect(json.families).toHaveLength(liveFamilies().length);
    for (const family of json.families) {
      expect(Object.keys(family).sort()).toEqual(
        ["barrier", "baseFamilyId", "blurb", "field", "headline", "id", "indeedAnyTitleQuery", "kind", "postedAs", "reach", "searchLinks", "url"].sort(),
      );
      expect(family.url).toBe(`https://www.example.com/roles/${family.id}`);
      expect(family.postedAs[0]?.title).toBe(family.headline);
      expect(family.searchLinks.map((link) => link.title)).toEqual(family.postedAs.map((item) => item.title));
      for (const link of family.searchLinks) {
        expect(link.linkedin).toContain("linkedin.com/jobs/search");
        expect(link.indeed).toContain("indeed.com/jobs?q=title%3A");
        expect(link.google).toContain("google.com/search");
      }
      if (family.baseFamilyId) expect(LIVE_FAMILY_IDS).toContain(family.baseFamilyId);
      expect(family.blurb === null || family.blurb.length > 0).toBe(true);
    }
    const csvRows = parseCsv(buildRolesCsv()).length - 1;
    expect(json.families.reduce((sum, family) => sum + family.postedAs.length, 0)).toBe(csvRows);
  });
});

describe("search links", () => {
  test("the Indeed OR string quotes each title, keeps & and apostrophes, drops inner quotes and duplicates", () => {
    expect(buildIndeedAnyTitleQuery(["Product Manager", "Product Owner"])).toBe('(title:"Product Manager" OR title:"Product Owner")');
    expect(buildIndeedAnyTitleQuery(["Learning & Development Manager", "Director's Assistant"])).toBe(
      `(title:"Learning & Development Manager" OR title:"Director's Assistant")`,
    );
    expect(buildIndeedAnyTitleQuery(['The "Best" Lead', "the best lead", "  "])).toBe('(title:"The Best Lead")');
    expect(buildIndeedAnyTitleQuery([])).toBe("");
    const url = buildIndeedAnyTitleUrl(["Learning & Development Manager", "Director's Assistant"], "Austin, TX");
    expect(url.startsWith("https://www.indeed.com/jobs?q=")).toBe(true);
    const parsed = new URL(url);
    expect(parsed.searchParams.get("q")).toBe(`(title:"Learning & Development Manager" OR title:"Director's Assistant")`);
    expect(parsed.searchParams.get("l")).toBe("Austin, TX");
    // No raw & or ' leaks into the query string.
    expect(url.split("?")[1]!.split("&")).toHaveLength(2);
    expect(url).not.toContain("'");
  });

  test("a location is trimmed, capped and passed to every board; none means no location parameter", () => {
    expect(normalizeLocation("   Austin,\n  TX  ")).toBe("Austin, TX");
    expect(normalizeLocation(["Denver", "x"])).toBe("Denver");
    expect(normalizeLocation(undefined)).toBe("");
    expect(normalizeLocation("x".repeat(200))).toHaveLength(80);

    const [withPlace] = buildTitleSearches(["Store Manager"], "  Austin, TX ");
    expect(new URL(withPlace!.links.linkedin).searchParams.get("location")).toBe("Austin, TX");
    expect(new URL(withPlace!.links.linkedin).searchParams.get("keywords")).toBe('"Store Manager"');
    expect(new URL(withPlace!.links.indeed).searchParams.get("l")).toBe("Austin, TX");
    expect(new URL(withPlace!.links.google).searchParams.get("q")).toBe('"Store Manager" jobs near Austin, TX');

    const [noPlace] = buildTitleSearches(["Store Manager"]);
    expect(new URL(noPlace!.links.linkedin).searchParams.has("location")).toBe(false);
    expect(new URL(noPlace!.links.indeed).searchParams.has("l")).toBe(false);

    const family = getFamily("store-manager")!;
    const search = buildFamilySearch(family, "Ohio");
    expect(search.titles.map((entry) => entry.title)).toEqual(postedCountViews(family).map((view) => view.title));
    expect(search.indeedAnyTitle?.query).toContain(`title:"${familyTitle(family)}"`);
    expect(new URL(search.indeedAnyTitle!.url).searchParams.get("l")).toBe("Ohio");
  });
});

describe("role page", () => {
  test("a retired id redirects permanently to the live family; unknown ids 404; live ids render", () => {
    const retired = CAREER_ROLE_FAMILIES.flatMap((family) => family.legacyIds.filter((id) => !LIVE_FAMILY_IDS.includes(id)).map((id) => ({ id, family })))[0]!;
    expect(retired).toBeTruthy();
    expect(resolveRolePage(retired.id)).toEqual({ kind: "redirect", to: `/roles/${retired.family.id}` });
    expect(resolveRolePage(retired.id, { location: "Austin, TX" })).toEqual({ kind: "redirect", to: `/roles/${retired.family.id}?location=Austin%2C%20TX` });
    expect(resolveRolePage("no-such-role")).toEqual({ kind: "not-found" });
    expect(resolveRolePage("")).toEqual({ kind: "not-found" });
    const live = resolveRolePage("product-manager");
    expect(live.kind).toBe("page");
  });

  test("the FAQ and its JSON-LD agree with the visible data", () => {
    for (const family of liveFamilies()) {
      const view = buildRolePageView(family);
      const faq = buildRoleFaq(family);
      expect(view.faq).toEqual(faq);
      const ld = buildFaqLd(faq);
      expect(ld["@type"]).toBe("FAQPage");
      expect(ld.mainEntity.map((item) => [item.name, item.acceptedAnswer.text])).toEqual(faq.map((item) => [item.question, item.answer]));
      for (const item of faq) {
        expect(item.question).not.toContain("undefined");
        expect(item.answer).not.toContain("undefined");
        // Our own wording around counts (catalog content and titles such as "Demand Planner" may use these words).
        if (/^(How many|Is )/.test(item.question)) expect(item.answer).not.toMatch(/open jobs|demand|hiring/i);
        expect(item.answer.trim().length).toBeGreaterThan(0);
      }
      const head = view.postedAs[0]!;
      const howMany = faq.find((item) => item.question.startsWith("How many"));
      expect(howMany?.answer).toContain(head.count.toLocaleString("en-US"));
      const others = view.postedAs.slice(1);
      const alsoCalled = faq.find((item) => item.question.startsWith("What else"));
      if (others.length) for (const other of others) expect(alsoCalled?.answer).toContain(other.title);
      else expect(alsoCalled).toBeUndefined();
    }
  });

  test("the Occupation JSON-LD names the display headline, the other posted strings and the SOC code when present", () => {
    for (const family of liveFamilies()) {
      const ld = buildOccupationLd(family, "https://www.example.com");
      expect(ld.name).toBe(familyTitle(family));
      const alternates = (ld as { alternateName?: string[] }).alternateName ?? [];
      expect(alternates).toEqual(postedCountViews(family).slice(1).map((view) => view.title));
      expect((ld as { occupationalCategory?: string }).occupationalCategory).toBe(family.blsSocCode || undefined);
      expect("description" in ld).toBe(Boolean(family.blurb.trim()));
      expect(JSON.stringify(ld)).not.toContain("undefined");
    }
  });

  test("a draft family with empty sections yields empty lists and nulls, never blank strings", () => {
    const base = getFamily("store-manager")!;
    const draft: CareerRoleFamily = {
      ...base,
      contentStatus: "draft",
      blurb: "",
      barrier: undefined,
      honestObstacleNote: undefined,
      taskVocabulary: [],
      typicalGaps: [],
      sourceBackgrounds: [],
      newsTerms: [],
      reach: "stretch",
    };
    const view = buildRolePageView(draft);
    expect(view.blurb).toBeNull();
    expect(view.barrier).toBeNull();
    expect(view.honestObstacleNote).toBeNull();
    expect(view.taskVocabulary).toEqual([]);
    expect(view.typicalGaps).toEqual([]);
    expect(view.sourceBackgrounds).toEqual([]);
    expect(view.faq.some((item) => item.question === "What do I need before applying?")).toBe(false);
    expect(JSON.stringify(view)).not.toContain("undefined");

    const withContent = buildRolePageView({ ...draft, barrier: "Most postings ask for two years in the base job", typicalGaps: ["Learn SQL."] });
    expect(withContent.barrier).toBe("Most postings ask for two years in the base job.");
    expect(withContent.faq.find((item) => item.question === "What do I need before applying?")?.answer).toBe(
      "Most postings ask for two years in the base job. Things to learn first: Learn SQL.",
    );
  });

  test("thin note appears only for 25–99 postings, with the count", () => {
    const family = getFamily("product-manager")!;
    applyTitleCountOverlay([{ title: family.headline, count: 42, checkedAt: "2026-12-10" }]);
    expect(buildRolePageView(family).thinNote).toBe("Only 42 postings: a real but small title.");
    clearTitleCountOverlay();
    expect(buildRolePageView(family).thinNote).toBeNull();
  });

  test("barrier and base family show only where they apply", () => {
    for (const family of liveFamilies()) {
      const view = buildRolePageView(family);
      if (family.reach === "open") expect(view.barrier).toBeNull();
      if (view.baseFamily) {
        expect(family.baseFamilyId).toBe(view.baseFamily.id);
        expect(view.baseFamily.url).toBe(`/roles/${family.baseFamilyId}`);
      }
      expect(view.related.every((link) => link.id !== family.id)).toBe(true);
    }
  });
});
