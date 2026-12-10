import { afterEach, describe, expect, test, vi } from "vitest";

// sitemap.ts also lists talent and example profiles; stub those sources so the test stays offline.
vi.mock("@/lib/runtime", () => ({
  runtimeListTalent: async () => [],
  runtimeFindUserByHandle: async () => null,
  runtimeListProjectsByUser: async () => [],
}));

import {
  CAREER_MAP_TITLE_IDS,
  CAREER_ROLE_FAMILIES,
  COUNTS_SNAPSHOT,
  HEADLINE_MIN_POSTINGS,
  POSTED_AS_MIN_POSTINGS,
  clearTitleCountOverlay,
  deriveCareerMapMoveType,
  describeCareerMapRole,
  findFamilyByTitle,
  getFamily,
  getTitleCount,
  isCareerMapTitleIdAllowed,
  isOfferable,
  postedTitles,
  resolveCareerMapPostedTitle,
} from "@aitutor/shared";
import {
  buildCareersAfterView,
  buildJobSearchView,
  buildRolesCsv,
  buildRolesIndex,
  buildRolesJson,
  jobSearchOptions,
  liveFamilies,
  qualifyingCareersAfterOrigins,
  resolveRolePage,
  translateJobTitle,
} from "@/lib/career-catalog/pages";
import { callTool } from "@/lib/mcp/tools";
import { buildMatchContext, findTitlesInText, sameTitleProblem, selectCareerMapCandidates } from "../../apps/web/lib/career-map/matching";
import { resolveCareerMapTitleId } from "../../apps/web/lib/career-map/generate";
import sitemap from "@/app/sitemap";

afterEach(() => clearTitleCountOverlay());

/** The four frontline families added on 2026-12-10 (counts from Hirebase via treg, same rule as the rest of the catalog). */
const FRONTLINE = [
  { id: "cashier", field: "retail", headline: "Cashier", alias: "Checkout Associate" },
  { id: "retail-sales-associate", field: "retail", headline: "Sales Associate", alias: "Retail Sales Associate" },
  { id: "warehouse-associate", field: "supply-chain", headline: "Warehouse Associate", alias: "Forklift Operator" },
  { id: "delivery-driver", field: "supply-chain", headline: "Delivery Driver", alias: "Courier" },
] as const;

describe("frontline families: catalog data", () => {
  test.each(FRONTLINE)("$id is live, in its field, and every posted string has a real count", ({ id, field, headline }) => {
    const family = getFamily(id)!;
    expect(family).not.toBeNull();
    expect(family.field).toBe(field);
    expect(family.headline).toBe(headline);
    expect(family.reach).toBe("open");
    expect(isOfferable(family)).toBe(true);
    expect(getTitleCount(headline)!.count).toBeGreaterThanOrEqual(HEADLINE_MIN_POSTINGS);
    for (const title of family.alsoPostedAs) {
      expect(COUNTS_SNAPSHOT.counts[title], title).toBeGreaterThanOrEqual(POSTED_AS_MIN_POSTINGS);
    }
    expect(postedTitles(family).length).toBe(family.alsoPostedAs.length + 1);
  });

  test("their posted titles resolve to them and to nothing else", () => {
    for (const { id, headline, alias } of FRONTLINE) {
      expect(findFamilyByTitle(headline)?.family.id, headline).toBe(id);
      expect(findFamilyByTitle(alias)?.family.id, alias).toBe(id);
    }
    expect(findFamilyByTitle("Senior Cashier")?.family.id).toBe("cashier");
    expect(findFamilyByTitle("Lead Warehouse Associate")?.family.id).toBe("warehouse-associate");
  });
});

describe("frontline families: the Career Map can keep the same title", () => {
  const cases = [
    { id: "cashier", title: "Cashier", text: "Cashier — Kroger (2021–2025)\nRang up purchases, balanced the cash drawer, handled returns and coupons, helped at self checkout." },
    { id: "retail-sales-associate", title: "Sales Associate", text: "Sales Associate — Target (2020–2025)\nHelped customers on the sales floor, restocked shelves, set up displays, signed up loyalty members." },
    { id: "warehouse-associate", title: "Warehouse Associate", text: "Warehouse Associate — Amazon fulfillment center (2019–2025)\nPicked and packed orders with an RF scanner, forklift certified, loaded and unloaded trucks." },
    { id: "delivery-driver", title: "Delivery Driver", text: "Delivery Driver — FedEx Ground contractor (2022–2025)\nDrove a box truck on a 120-stop delivery route, scanned packages and captured proof of delivery." },
  ] as const;

  test.each(cases)("$title résumé: own-title family is first, required among the four roles, and labelled same title", ({ id, title, text }) => {
    expect(findTitlesInText(text)[0]?.family.id).toBe(id);
    const ctx = buildMatchContext(text, title);
    expect(ctx.ownTitleFamilyId).toBe(id);
    const candidates = selectCareerMapCandidates(text, ctx);
    expect(candidates[0]).toMatchObject({ reason: "own-title", primaryGate: null });
    expect(candidates[0]!.family.id).toBe(id);
    expect(isCareerMapTitleIdAllowed(id)).toBe(true);
    expect(CAREER_MAP_TITLE_IDS).toContain(id);
    expect(sameTitleProblem(["account-executive", "store-manager", "customer-service-representative", "warehouse-supervisor"], ctx)).toContain(`"${title}"`);
    expect(sameTitleProblem([id, "store-manager", "customer-service-representative", "warehouse-supervisor"], ctx)).toBeNull();
    expect(deriveCareerMapMoveType(getFamily(id)!, ctx.ownTitleFamilyId)).toBe("same-title");
    const described = describeCareerMapRole({ titleId: id }, { previousTitle: title })!;
    expect(described).toMatchObject({ familyId: id, postedTitle: title, moveType: "same-title", retired: false });
    expect(described.count?.label).toContain("US postings had this title in the last 30 days");
    expect(resolveCareerMapTitleId(title)).toBe(id);
  });

  test("a posted alias stays as written (a Retail Sales Associate is not renamed)", () => {
    expect(resolveCareerMapPostedTitle(getFamily("retail-sales-associate")!, "Retail Sales Associate")).toBe("Retail Sales Associate");
    expect(resolveCareerMapPostedTitle(getFamily("warehouse-associate")!, "forklift operator")).toBe("Forklift Operator");
  });
});

describe("frontline families: public pages, files, tools and sitemap", () => {
  test("/roles counts are computed from the catalog, not typed", () => {
    const index = buildRolesIndex();
    const live = liveFamilies();
    expect(index.familyCount).toBe(live.length);
    expect(index.familyCount).toBe(CAREER_ROLE_FAMILIES.filter(isOfferable).length);
    expect(index.titleCount).toBe(live.reduce((sum, family) => sum + postedTitles(family).length, 0));
    for (const { id, field } of FRONTLINE) {
      const group = index.groups.find((entry) => entry.field === field)!;
      expect(group.families.map((entry) => entry.id), id).toContain(id);
    }
  });

  test("/roles/<id>, roles.json and roles.csv include each family", () => {
    const json = buildRolesJson("https://example.test");
    const csv = buildRolesCsv();
    for (const { id, headline, alias } of FRONTLINE) {
      const page = resolveRolePage(id);
      expect(page.kind, id).toBe("page");
      if (page.kind === "page") expect(page.view.title).toBe(headline);
      const entry = json.families.find((family) => family.id === id)!;
      expect(entry.headline).toBe(headline);
      expect(entry.postedAs.map((item) => item.title)).toContain(alias);
      expect(csv).toContain(`\r\n${headline},${id},${headline},`);
      expect(csv).toContain(`\r\n${alias},${id},${headline},`);
    }
  });

  test("job-title translator and job search pick them up", () => {
    const cashier = translateJobTitle("Cashier");
    expect(cashier).toMatchObject({ kind: "match", relation: "still-posted", family: { id: "cashier" } });
    const forklift = translateJobTitle("Forklift Operator");
    expect(forklift).toMatchObject({ kind: "match", family: { id: "warehouse-associate" } });
    const options = jobSearchOptions().flatMap((group) => group.options.map((option) => option.id));
    for (const { id } of FRONTLINE) expect(options).toContain(id);
    const view = buildJobSearchView("delivery-driver", "Columbus, OH")!;
    expect(view.family.id).toBe("delivery-driver");
    expect(view.search.titles[0]!.links.indeed).toContain("Delivery%20Driver");
  });

  test("public MCP tools return them", () => {
    const listed = callTool("list_role_families", { field: "supply-chain", limit: 100 });
    expect((listed.structuredContent as any).families.map((family: any) => family.id)).toEqual(expect.arrayContaining(["warehouse-associate", "delivery-driver"]));
    const got = callTool("get_role_family", { id: "cashier" });
    expect((got.structuredContent as any).title).toBe("Cashier");
    const translated = callTool("translate_job_title", { title: "Sales Associate" });
    expect((translated.structuredContent as any)).toMatchObject({ match: "posted-title", family: { id: "retail-sales-associate" }, postedTitle: "Sales Associate" });
    const links = callTool("build_job_search_links", { title: "Delivery Driver" });
    expect((links.structuredContent as any).searches[0].title).toBe("Delivery Driver");
    const matched = callTool("match_background", { background: "Picked and packed orders in a fulfillment center with an RF scanner; forklift certified; pallet jack; shipping and receiving." });
    expect((matched.structuredContent as any).candidates[0].id).toBe("warehouse-associate");
  });

  test("the sitemap lists the role pages and the careers-after pages that qualify", async () => {
    const paths = (await sitemap()).map((entry) => new URL(entry.url).pathname);
    for (const { id } of FRONTLINE) expect(paths).toContain(`/roles/${id}`);
    const qualifying = qualifyingCareersAfterOrigins().map((origin) => origin.slug);
    expect(qualifying).toEqual(expect.arrayContaining(["cashier", "retail-sales-associate", "warehouse-associate"]));
    for (const slug of qualifying) expect(paths).toContain(`/careers-after/${slug}`);
    expect(buildCareersAfterView("cashier")!.own?.id).toBe("cashier");
  });
});
