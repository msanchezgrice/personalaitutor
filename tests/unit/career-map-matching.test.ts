import { describe, expect, test } from "vitest";
import {
  CAREER_MAP_ROLE_COUNT,
  CAREER_MAP_TITLE_IDS,
  EXAMPLE_CAREER_MAP,
  LEGACY_CAREER_MAP_TITLES,
  careerMapSchema,
  deriveCareerMapMoveType,
  describeCareerMapRole,
  describeCareerMapRoles,
  getCareerMapTitle,
  getFamily,
  getLegacyCareerMapTitle,
  isCareerMapTitleIdAllowed,
  resolveCareerMapPostedTitle,
} from "@aitutor/shared";
import {
  applyRoleGates,
  buildMatchContext,
  findTitlesInText,
  sameTitleProblem,
  selectCareerMapCandidates,
  type CareerMapMatchContext,
} from "../../apps/web/lib/career-map/matching";
import { CAREER_MAP_MAX_OUTPUT_TOKENS } from "../../apps/web/lib/career-map/generate";
import { LEGACY_STORED_MAP } from "./career-map-fixtures";

function context(partial: Partial<CareerMapMatchContext>): CareerMapMatchContext {
  return { ownTitleFamilyId: null, titleFamilyIds: new Set(), scores: new Map(), inputMentionsAi: false, ...partial };
}

describe("titles come from the catalog; old ids keep working", () => {
  test("only live offerable family ids are valid for new maps", () => {
    expect(CAREER_MAP_TITLE_IDS.length).toBe(CAREER_MAP_ROLE_COUNT);
    expect(CAREER_MAP_TITLE_IDS).toContain("marketing-manager");
    expect(isCareerMapTitleIdAllowed("marketing-manager")).toBe(true);
    expect(isCareerMapTitleIdAllowed("gtm-engineer")).toBe(true);
    // Old coined ids are readable but never written into a new map.
    expect(isCareerMapTitleIdAllowed("lifecycle-automation-lead")).toBe(false);
    expect(isCareerMapTitleIdAllowed("prompt-wizard")).toBe(false);
  });

  test("getCareerMapTitle answers for every one of the 83 old ids and every live id", () => {
    expect(LEGACY_CAREER_MAP_TITLES).toHaveLength(83);
    for (const legacy of LEGACY_CAREER_MAP_TITLES) {
      const resolved = getCareerMapTitle(legacy.id);
      expect(resolved, legacy.id).not.toBeNull();
      expect(resolved!.id).toBe(legacy.id); // the stored id is kept
      if (resolved!.retired) expect(resolved!.legacyTitle).toBe(legacy.title);
    }
    for (const id of CAREER_MAP_TITLE_IDS) {
      const resolved = getCareerMapTitle(id)!;
      expect(resolved.retired).toBe(false);
      expect(resolved.familyId).toBe(id);
    }
    expect(getCareerMapTitle("chief-vibes-officer")).toBeNull();
  });

  test("a retired id shows its replacement family and carries the old title", () => {
    const resolved = getCareerMapTitle("lifecycle-automation-lead")!;
    expect(resolved).toMatchObject({ id: "lifecycle-automation-lead", familyId: "marketing-operations-manager", retired: true });
    expect(resolved.legacyTitle).toBe(getLegacyCareerMapTitle("lifecycle-automation-lead")!.title);
    expect(resolved.title).not.toBe(resolved.legacyTitle);
  });

  test("a map stored before the catalog still reads (never re-validated) and describes", () => {
    const roles = describeCareerMapRoles(LEGACY_STORED_MAP);
    expect(roles.primary).not.toBeNull();
    expect(roles.alternates).toHaveLength(3);
    const retired = roles.alternates.find((role) => role.retired)!;
    expect(retired.legacyNote).toContain(`'${retired.legacyTitle}' is shown as '${retired.title}'`);
    // Old stored queries are ignored: links are rebuilt from posted titles.
    expect(roles.primary!.searchLinks[0]!.title).toBe(roles.primary!.postedTitle);
    // The old schema shape (searchQueries) still parses.
    expect(careerMapSchema.safeParse(EXAMPLE_CAREER_MAP).success).toBe(true);
  });

  test("describeCareerMapRole gives the UI everything it needs", () => {
    const described = describeCareerMapRole(EXAMPLE_CAREER_MAP.primary)!;
    expect(described).toMatchObject({
      titleId: "product-marketing-manager",
      familyId: "product-marketing-manager",
      postedTitle: "Product Marketing Manager",
      moveType: "adjacent",
      retired: false,
      legacyNote: null,
    });
    // Her own title stays on the map as an alternate.
    expect(describeCareerMapRole(EXAMPLE_CAREER_MAP.alternates[1])).toMatchObject({
      titleId: "marketing-manager",
      postedTitle: "Marketing Manager",
      moveType: "same-title",
      moveTypeLabel: "Same title, updated work",
    });
    expect(described.count?.label).toBeTruthy();
    expect(described.searchLinks.length).toBeGreaterThanOrEqual(1);
    expect(describeCareerMapRole({ titleId: "nope" })).toBeNull();
    // Derived when not stored, from the person's own title.
    expect(describeCareerMapRole({ titleId: "marketing-manager" }, { previousTitle: "Senior Marketing Manager" })!.moveType).toBe("same-title");
    expect(describeCareerMapRole({ titleId: "content-manager" }, { previousTitle: "Senior Marketing Manager" })!.moveType).not.toBe("same-title");
  });

  test("postedTitle: the headline or a posted-as string with enough postings, else the display headline", () => {
    const family = getFamily("marketing-operations-manager")!;
    expect(resolveCareerMapPostedTitle(family, "lifecycle marketing manager")).toBe("Lifecycle Marketing Manager");
    expect(resolveCareerMapPostedTitle(family, "Chief Growth Wizard")).toBe(getCareerMapTitle(family.id)!.title);
    expect(resolveCareerMapPostedTitle(family, undefined)).toBe(getCareerMapTitle(family.id)!.title);
    expect(deriveCareerMapMoveType(getFamily("marketing-manager")!, "marketing-manager")).toBe("same-title");
  });
});

describe("matching", () => {
  test("the person's own title and history titles are found in the text", () => {
    expect(findTitlesInText("Senior Marketing Manager — Game Studio (2018–2025)").map((entry) => entry.family.id)).toEqual(["marketing-manager"]);
    expect(findTitlesInText("I was a QA tester at a mobile game studio.").map((entry) => entry.family.id)).toContain("qa-analyst");
    const ctx = buildMatchContext("Paralegal at Smith LLP\nPreviously: Legal Assistant", "Senior Paralegal");
    expect(ctx.ownTitleFamilyId).toBe("paralegal");
    expect(ctx.inputMentionsAi).toBe(false);
  });

  test("candidates start with the own-title family and are all offerable", () => {
    const text = "Senior Marketing Manager at a game studio. Planned launches, wrote lifecycle emails, ran paid media.";
    const ctx = buildMatchContext(text, "Senior Marketing Manager");
    const candidates = selectCareerMapCandidates(text, ctx);
    expect(candidates[0]!.family.id).toBe("marketing-manager");
    expect(candidates.length).toBeGreaterThanOrEqual(8);
    for (const candidate of candidates) expect(isCareerMapTitleIdAllowed(candidate.family.id)).toBe(true);
  });

  test("same title must be among the four roles", () => {
    const ctx = context({ ownTitleFamilyId: "marketing-manager", titleFamilyIds: new Set(["marketing-manager"]) });
    expect(sameTitleProblem(["marketing-manager", "content-manager", "product-marketing-manager", "digital-marketing-manager"], ctx)).toBeNull();
    expect(sameTitleProblem(["content-manager", "product-marketing-manager", "digital-marketing-manager", "marketing-analyst"], ctx)).toContain(
      "do not rename a job that has not been renamed",
    );
    expect(sameTitleProblem(["content-manager", "a", "b", "c"], context({}))).toBeNull();
  });

  test("a stretch family is primary only when its base job matches; otherwise it swaps with the best valid alternate", () => {
    const ids = ["ai-product-manager", "product-analyst", "business-analyst", "project-manager"];
    const noBase = applyRoleGates(ids, context({ scores: new Map([["product-analyst", 5]]) }));
    expect(noBase.problems).toEqual([]);
    expect(noBase.promotedIndex).toBe(1);
    expect(noBase.ids[0]).toBe("product-analyst");
    expect(noBase.ids).toContain("ai-product-manager");
    expect(noBase.laterStepIds).toContain("ai-product-manager");

    // With the base job (product manager) in the text and AI mentioned, it may stay primary.
    const withBase = applyRoleGates(
      ids,
      context({ titleFamilyIds: new Set(["product-manager"]), scores: new Map([["product-manager", 9]]), inputMentionsAi: true }),
    );
    expect(withBase.promotedIndex).toBeNull();
    expect(withBase.ids[0]).toBe("ai-product-manager");
  });

  test("an advanced family is never primary without strong signals, and at most one per map", () => {
    const gated = applyRoleGates(["ai-engineer", "data-analyst", "business-analyst", "product-analyst"], context({}));
    expect(gated.ids[0]).not.toBe("ai-engineer");
    const two = applyRoleGates(["data-analyst", "ai-engineer", "forward-deployed-engineer", "product-analyst"], context({}));
    expect(two.problems.join(" ")).toContain("At most one advanced role per map");
  });

  test("a family whose title the person has held does not count toward the one-advanced limit", () => {
    const held = context({ ownTitleFamilyId: "ai-engineer", titleFamilyIds: new Set(["ai-engineer"]) });
    const kept = applyRoleGates(["ai-engineer", "forward-deployed-engineer", "data-analyst", "product-analyst"], held);
    expect(kept.problems).toEqual([]);
    expect(kept.ids[0]).toBe("ai-engineer");
    // Two advanced families the person has NOT held are still rejected.
    const twoNew = applyRoleGates(["ai-engineer", "forward-deployed-engineer", "head-of-ai", "product-analyst"], held);
    expect(twoNew.problems.join(" ")).toContain("At most one advanced role per map");
  });

  test("the output budget covers the longer answer without a reworded line per row", () => {
    expect(CAREER_MAP_MAX_OUTPUT_TOKENS).toBeGreaterThan(3400);
    expect(CAREER_MAP_MAX_OUTPUT_TOKENS).toBeLessThan(4500);
  });
});

describe("gaps for a title the person has held", () => {
  test("the model's brief drops the newcomer gaps for the held title and lists only tools the text does not name", async () => {
    const { buildCandidateFamiliesPromptBlock, buildMatchContext, selectCareerMapCandidates, unmentionedExpectedTools } = await import(
      "../../apps/web/lib/career-map/matching"
    );
    const { getFamily } = await import("@aitutor/shared");
    const text =
      "Product Manager at a payments company for 6 years. Wrote product requirement documents, ran sprint planning in Jira and tracked activation and retention in Amplitude.";
    const context = buildMatchContext(text);
    expect(context.ownTitleFamilyId).toBe("product-manager");
    const candidates = selectCareerMapCandidates(text, context);
    const block = buildCandidateFamiliesPromptBlock(candidates, text);
    const family = getFamily("product-manager")!;
    const own = block.split(/\n(?=\d+\. \[)/).find((part) => part.includes("[product-manager]"))!;
    expect(own).toContain("the person has held this title");
    expect(own).not.toContain("typical gaps:");
    for (const gap of family.typicalGaps) expect(own).not.toContain(gap);
    const tools = unmentionedExpectedTools(family, text);
    expect(tools).not.toContain("Jira");
    expect(tools).not.toContain("Amplitude");
    expect(tools.length).toBeGreaterThan(0);
    // A family the person has not held keeps its typical gaps.
    const other = candidates.find((entry) => entry.reason !== "own-title" && entry.reason !== "title-history" && entry.family.typicalGaps.length)!;
    const otherBlock = block.split(/\n(?=\d+\. \[)/).find((part) => part.includes(`[${other.family.id}]`))!;
    expect(otherBlock).toContain("typical gaps:");
  });
});

describe("own title in a paragraph", () => {
  test("a title that opens a sentence of a long paragraph is found; a title named in passing is not", async () => {
    const { findTitlesInText } = await import("../../apps/web/lib/career-map/matching");
    const paragraph =
      "Product Manager at a B2B payments software company for 6 years. Owned the invoicing product roadmap, wrote product requirement documents, worked with the Data Analyst and the Sales Engineer on pricing. Before that, customer service representative at an internet provider for 2 years.";
    expect(paragraph.length).toBeGreaterThan(120);
    const ids = findTitlesInText(paragraph).map((entry) => entry.family.id);
    expect(ids[0]).toBe("product-manager");
    expect(ids).toContain("customer-support-specialist");
    expect(ids).not.toContain("data-analyst");
    expect(ids).not.toContain("solutions-engineer");
    expect(findTitlesInText("I was an accounts payable clerk for four years at a distributor that sold construction supplies across three states, keying invoices every day.").map((entry) => entry.family.id)).toEqual(["accounts-payable-specialist"]);
  });
  it("puts related families ahead of a one-word match from another field", () => {
    const text = "Accounts payable clerk at a regional distributor for 6 years. Entered about 200 vendor invoices weekly into the accounting system. Matched invoices to purchase orders and receiving slips.";
    const candidates = selectCareerMapCandidates(text);
    const ids = candidates.map((entry) => entry.family.id);
    expect(ids[0]).toBe("accounts-payable-specialist");
    const sales = candidates.find((entry) => entry.family.id === "account-executive");
    if (sales) {
      expect(sales.reason).toBe("breadth");
      expect(ids.indexOf("account-executive")).toBeGreaterThan(ids.indexOf("payroll-specialist"));
    }
    expect(candidates.filter((entry) => entry.reason === "match").every((entry) => entry.score >= 3)).toBe(true);
  });
});

test("a software background keeps plausible technical paths ahead of unrelated records work", () => {
  const text = "Senior Software Engineer\n10+ years\nI am a senior software engineer working on an online ordering service. I maintain the background jobs that import orders, investigate retries and duplicate records and review deployment plans with the team.";
  const candidates = selectCareerMapCandidates(text);
  expect(candidates.map((c) => c.family.id)).toEqual(expect.arrayContaining(["software-engineer", "devops-engineer", "qa-analyst"]));
  expect(candidates.filter((c) => c.family.field === "healthcare")).toHaveLength(0);
});

test("clinical evidence still brings up records work even for an engineering title", () => {
  const candidates = selectCareerMapCandidates("Software Engineer\nI merge duplicate patient records in the hospital EHR and reconcile medical records.");
  expect(candidates.some((c) => c.family.id === "health-information-specialist" && c.score >= 3)).toBe(true);
});
