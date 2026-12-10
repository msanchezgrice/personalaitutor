import { afterEach, describe, expect, test, vi } from "vitest";
import { COUNTS_SNAPSHOT, LIVE_FAMILY_IDS, clearTitleCountOverlay } from "@aitutor/shared";
import { ANNOTATION_JUSTIFICATIONS, MCP_TOOLS, callTool, getToolDefinition, sourceLine, type ToolCallResult } from "@/lib/mcp/tools";
import { validateJson } from "@/lib/mcp/schema";

const DATE = COUNTS_SNAPSHOT.checkedAt;
const AP = "https://www.myaiskilltutor.com/roles/accounts-payable-specialist";

afterEach(() => {
  clearTitleCountOverlay();
  vi.restoreAllMocks();
});

/** Calls a tool and checks the result against the tool's output schema. */
function run(name: string, args: Record<string, unknown>) {
  const result = callTool(name, args);
  expect(result.isError).toBeUndefined();
  const problems = validateJson(getToolDefinition(name)!.outputSchema, result.structuredContent);
  expect(problems).toEqual([]);
  expect(result.content.some((block) => block.text === JSON.stringify(result.structuredContent))).toBe(true);
  return result.structuredContent as Record<string, any>;
}

function expectError(result: ToolCallResult, contains: string) {
  expect(result.isError).toBe(true);
  expect(result.structuredContent).toBeUndefined();
  expect(result.content[0]!.text).toContain(contains);
}

describe("tool definitions", () => {
  test("five tools in a stable order, each read-only with title, schemas and annotations", () => {
    expect(MCP_TOOLS.map((tool) => tool.name)).toEqual(["list_role_families", "get_role_family", "translate_job_title", "match_background", "build_job_search_links"]);
    for (const tool of MCP_TOOLS) {
      expect(tool.name.length).toBeLessThanOrEqual(64);
      expect(tool.title).toBeTruthy();
      expect(tool.description.length).toBeGreaterThan(80);
      expect(tool.inputSchema.type).toBe("object");
      expect(tool.outputSchema.type).toBe("object");
      expect(tool.outputSchema.required).toEqual(expect.arrayContaining(["source", "checkedAt"]));
      expect(tool.annotations).toEqual({ title: expect.any(String), readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false });
    }
    expect(Object.keys(ANNOTATION_JUSTIFICATIONS).sort()).toEqual(["destructiveHint", "idempotentHint", "openWorldHint", "readOnlyHint"]);
  });

  test("source line wording", () => {
    expect(sourceLine("2026-12-10")).toBe("US job postings from the last 30 days whose title contains these words, from one job index, counted on Dec 10, 2026");
  });
});

describe("list_role_families", () => {
  test("filters by field and returns counts, dates and page URLs", () => {
    const out = run("list_role_families", { field: "finance" });
    const ap = out.families.find((family: any) => family.id === "accounts-payable-specialist");
    expect(ap).toEqual({
      id: "accounts-payable-specialist",
      title: "Accounts Payable Specialist",
      field: "finance",
      fieldLabel: "Finance and accounting",
      kind: "reshaped",
      reach: "open",
      postedTitleCount: expect.any(Number),
      headlineCount: { title: "Accounts Payable Specialist", count: COUNTS_SNAPSHOT.counts["Accounts Payable Specialist"], checkedAt: DATE },
      url: AP,
    });
    expect(out.families.every((family: any) => family.field === "finance")).toBe(true);
    expect(out.source).toBe(sourceLine(DATE));
  });

  test("paginates with limit and cursor; query matches posted titles", () => {
    const first = run("list_role_families", { limit: 2 });
    expect(first.families).toHaveLength(2);
    expect(first.total).toBeGreaterThan(2);
    const second = run("list_role_families", { limit: 2, cursor: first.nextCursor });
    expect(second.families[0].id).not.toBe(first.families[0].id);
    const billing = run("list_role_families", { query: "billing specialist" });
    expect(billing.families.map((family: any) => family.id)).toContain("accounts-payable-specialist");
    expect(run("list_role_families", {}).families.length).toBeLessThanOrEqual(50);
  });

  test("bad filters and cursors are tool errors", () => {
    expectError(callTool("list_role_families", { field: "astrology" }), "must be one of");
    expectError(callTool("list_role_families", { limit: 500 }), "at most 100");
    expectError(callTool("list_role_families", { cursor: "abc" }), "cursor is not valid");
    expectError(callTool("list_role_families", { nope: 1 }), "not an accepted field");
  });
});

describe("get_role_family", () => {
  test("accounts-payable-specialist: headline, a posted title with count and date, vocabulary, page URL", () => {
    const out = run("get_role_family", { id: "accounts-payable-specialist" });
    expect(out.title).toBe("Accounts Payable Specialist");
    expect(out.url).toBe(AP);
    expect(out.resolvedFrom).toEqual({ input: "accounts-payable-specialist", via: "id", matchedTitle: null });
    expect(out.postedTitles[0]).toEqual({ title: "Accounts Payable Specialist", count: COUNTS_SNAPSHOT.counts["Accounts Payable Specialist"], checkedAt: DATE, isHeadline: true });
    expect(out.postedTitles).toContainEqual({ title: "Billing Specialist", count: COUNTS_SNAPSHOT.counts["Billing Specialist"], checkedAt: DATE, isHeadline: false });
    expect(out.taskVocabulary.length).toBeGreaterThan(0);
    expect(out.taskVocabulary[0]).toEqual({ then: expect.any(String), postedAs: expect.any(String), expectedTools: expect.any(Array), whatChanged: expect.any(String) });
    expect(out.headlineSearch.indeed).toBe("https://www.indeed.com/jobs?q=title%3A%28%22Accounts%20Payable%20Specialist%22%29");
    expect(out.relatedFamilies.every((family: any) => family.url.startsWith("https://www.myaiskilltutor.com/roles/"))).toBe(true);
    expect(out.checkedAt).toBe(DATE);
  });

  test("resolves an old id and a posted title; unknown ids are tool errors", () => {
    expect(run("get_role_family", { id: "agent-ops-lead" }).resolvedFrom.via).toBe("old-id");
    const byTitle = run("get_role_family", { id: "Billing Specialist" });
    expect(byTitle.id).toBe("accounts-payable-specialist");
    expect(byTitle.resolvedFrom).toEqual({ input: "Billing Specialist", via: "title", matchedTitle: "Billing Specialist" });
    expectError(callTool("get_role_family", { id: "chief-wizard" }), "No role family matches");
    expectError(callTool("get_role_family", {}), "is required");
  });

  test("stretch families carry a barrier and a base family", () => {
    const out = run("get_role_family", { id: "ai-product-manager" });
    expect(out.reach).toBe("stretch");
    expect(out.barrier).toBeTruthy();
    expect(out.baseFamily?.id).toBe("product-manager");
  });
});

describe("translate_job_title", () => {
  test("an exact posted title", () => {
    const out = run("translate_job_title", { title: "Accounts Payable Specialist" });
    expect(out.match).toBe("posted-title");
    expect(out.family).toEqual({ id: "accounts-payable-specialist", title: "Accounts Payable Specialist", url: AP });
    expect(out.postedTitle).toBe("Accounts Payable Specialist");
    expect(out.inputTitle).toEqual({ counted: true, count: COUNTS_SNAPSHOT.counts["Accounts Payable Specialist"], checkedAt: DATE });
    expect(out.alsoPostedAs).toContainEqual({ title: "Billing Specialist", count: COUNTS_SNAPSHOT.counts["Billing Specialist"], checkedAt: DATE });
    expect(out.note).toContain("still the title employers post");
  });

  test("a level word is folded (Sr.), and the level title itself is not claimed as counted", () => {
    const out = run("translate_job_title", { title: "Sr. Accounts Payable Specialist" });
    expect(out.match).toBe("posted-title");
    expect(out.family.id).toBe("accounts-payable-specialist");
    expect(out.inputTitle.counted).toBe(false);
  });

  test("a retired coined title resolves to the real family, marked as an old name", () => {
    const out = run("translate_job_title", { title: "Agent Operations Lead" });
    expect(out.match).toBe("old-name");
    expect(out.matchedTitle).toBe("Agent Operations Lead");
    expect(LIVE_FAMILY_IDS).toContain(out.family.id);
    expect(out.postedTitle).not.toBe("Agent Operations Lead");
    expect(out.note).toContain("older title this site used");
  });

  test("nonsense and a lone generic word give none, never a guess", () => {
    for (const title of ["Zorblax Wizard", "Manager", "asdf qwerty"]) {
      const out = run("translate_job_title", { title });
      expect(out.match).toBe("none");
      expect(out.family).toBeNull();
      expect(out.closest).toEqual([]);
    }
  });

  test("closest candidates are labelled as candidates, not equivalents", () => {
    const out = run("translate_job_title", { title: "Software Developer" });
    if (out.match === "closest") {
      expect(out.family).toBeNull();
      expect(out.note).toContain("not the same job");
      expect(out.closest.every((entry: any) => entry.score >= 3)).toBe(true);
    } else {
      expect(["posted-title", "none"]).toContain(out.match);
    }
  });

  test("input cap", () => {
    expectError(callTool("translate_job_title", { title: "x".repeat(121) }), "at most 120 characters");
    expectError(callTool("translate_job_title", { title: "   " }), "title is empty");
  });
});

describe("match_background", () => {
  test("ranks the matching family first with signals, reach and barrier", () => {
    const out = run("match_background", { background: "I processed vendor invoices, ran payment batches and did three way match for five years." });
    expect(out.candidates[0]).toMatchObject({ rank: 1, id: "accounts-payable-specialist", url: AP, reach: "open", barrier: null });
    expect(out.candidates[0].matchedSignals).toEqual(expect.arrayContaining(["three way match"]));
    expect(out.method).toContain("not an assessment of the person");
    expect(out.stored).toBe(false);
    expect(out.note).toContain("not stored");
  });

  test("the text is not logged", () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((level) => vi.spyOn(console, level).mockImplementation(() => undefined));
    run("match_background", { background: "Private note: I was a payroll clerk at Acme." });
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  test("limit and size caps", () => {
    expect(run("match_background", { background: "invoices, payroll, financial analysis, bookkeeping, reconciliations", limit: 2 }).candidates.length).toBeLessThanOrEqual(2);
    expectError(callTool("match_background", { background: "a".repeat(4001) }), "at most 4000 characters");
    expectError(callTool("match_background", { background: "invoices", limit: 11 }), "at most 10");
    expect(run("match_background", { background: "zzz qqq" }).candidates).toEqual([]);
  });
});

describe("build_job_search_links", () => {
  test("exact URLs for a posted title with a location, plus two other posted titles", () => {
    const out = run("build_job_search_links", { title: "Accounts Payable Specialist", location: "Austin, TX" });
    expect(out.searches[0]).toEqual({
      title: "Accounts Payable Specialist",
      linkedin: "https://www.linkedin.com/jobs/search/?keywords=%22Accounts%20Payable%20Specialist%22&f_TPR=r2592000&location=Austin%2C%20TX",
      indeed: "https://www.indeed.com/jobs?q=title%3A%28%22Accounts%20Payable%20Specialist%22%29&l=Austin%2C%20TX",
      google: "https://www.google.com/search?q=%22Accounts+Payable+Specialist%22+jobs+near+Austin%2C+TX",
    });
    expect(out.searches).toHaveLength(3);
    expect(out.location).toBe("Austin, TX");
    expect(out.linkedinNote).toContain("quoted keyword searches");
    expect(out.family.url).toBe(AP);
  });

  test("a family id searches its headline", () => {
    expect(run("build_job_search_links", { title: "accounts-payable-specialist" }).title).toBe("Accounts Payable Specialist");
  });

  test("rejects titles that are not posted titles in the catalog, and over-long input", () => {
    expectError(callTool("build_job_search_links", { title: "Chief Vibes Officer" }), "is not a posted title in the catalog");
    expectError(callTool("build_job_search_links", { title: "Accounts Payable Specialist", location: "x".repeat(81) }), "at most 80 characters");
  });
});

describe("validator", () => {
  test("catches wrong shapes", () => {
    const schema = getToolDefinition("translate_job_title")!.outputSchema;
    expect(validateJson(schema, { input: "x" }).length).toBeGreaterThan(0);
    expect(validateJson({ type: "object", properties: { a: { type: "integer" } }, additionalProperties: false }, { a: 1.5 })).toEqual(["$.a: expected integer, got number"]);
  });
});
