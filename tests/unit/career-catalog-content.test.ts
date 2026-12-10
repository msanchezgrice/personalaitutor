import { describe, expect, test } from "vitest";
import { CAREER_ROLE_FAMILIES, getFamily, type CareerRoleFamily } from "../../packages/shared/src/career-catalog";

const ready = CAREER_ROLE_FAMILIES.filter((family) => family.contentStatus === "ready");
const drafts = CAREER_ROLE_FAMILIES.filter((family) => family.contentStatus === "draft");

const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
const isOneSentence = (text: string) => /^[A-Z"].*[.]$/.test(text.trim()) && !/[.!?]\s+[A-Z]/.test(text.trim());

/** Words that would make a blurb a demand or pay claim (honesty rules). */
const BLURB_FORBIDDEN = /\$|\bsalary\b|\bpay\b|\bin demand\b|\bhigh[- ]demand\b|\bfastest[- ]growing\b|\bhot\b|\bbooming\b|\d/i;

function completenessProblems(family: CareerRoleFamily): string[] {
  const problems: string[] = [];
  const range = (label: string, length: number, min: number, max: number) => {
    if (length < min || length > max) problems.push(`${label}: ${length} (want ${min}-${max})`);
  };
  if (!family.blurb.trim()) problems.push("blurb empty");
  else {
    if (!isOneSentence(family.blurb)) problems.push("blurb is not one sentence");
    if (BLURB_FORBIDDEN.test(family.blurb)) problems.push("blurb mentions pay, demand or numbers");
  }
  if (family.reach !== "open") {
    if (!family.barrier?.trim()) problems.push(`${family.reach} family has no barrier`);
    else if (!isOneSentence(family.barrier)) problems.push("barrier is not one sentence");
  }
  range("signals", family.signals.length, 12, 30);
  if (new Set(family.signals).size !== family.signals.length) problems.push("duplicate signals");
  for (const signal of family.signals) if (signal !== signal.toLowerCase() || !signal.trim()) problems.push(`bad signal "${signal}"`);
  range("sourceBackgrounds", family.sourceBackgrounds.length, 4, 10);
  range("coreCapabilities", family.coreCapabilities.length, 3, 6);
  range("typicalGaps", family.typicalGaps.length, 3, 4);
  range("taskVocabulary", family.taskVocabulary.length, 5, 8);
  for (const [index, entry] of family.taskVocabulary.entries()) {
    if (!entry.then.trim() || !entry.postedAs.trim() || !entry.whatChanged.trim()) problems.push(`taskVocabulary[${index}] has an empty field`);
    range(`taskVocabulary[${index}].expectedTools`, entry.expectedTools.length, 1, 4);
    for (const tool of entry.expectedTools) if (!tool.trim()) problems.push(`taskVocabulary[${index}] has an empty tool`);
    if (entry.whatChanged.trim() && !isOneSentence(entry.whatChanged)) problems.push(`taskVocabulary[${index}].whatChanged is not one sentence`);
  }
  const postedAs = family.taskVocabulary.map((entry) => entry.postedAs.toLowerCase());
  if (new Set(postedAs).size !== postedAs.length) problems.push("duplicate taskVocabulary.postedAs");
  range("newsTerms", family.newsTerms.length, 4, 8);
  for (const term of family.newsTerms) if (wordCount(term) < 2) problems.push(`newsTerm "${term}" is not multi-word`);
  return problems;
}

describe("content completeness", () => {
  test("the ai and engineering fields are authored in full", () => {
    for (const family of CAREER_ROLE_FAMILIES.filter((entry) => entry.field === "ai" || entry.field === "engineering")) {
      expect(family.contentStatus, family.id).toBe("ready");
    }
    expect(ready.length).toBeGreaterThanOrEqual(14);
  });

  test.each(CAREER_ROLE_FAMILIES.map((family) => [family.id, family] as const))("%s", (_id, family) => {
    if (family.contentStatus === "draft") return; // drafts are filled by later work packages
    expect(completenessProblems(family)).toEqual([]);
  });

  test("stretch and advanced families authored as ready have a barrier", () => {
    for (const family of ready.filter((entry) => entry.reach !== "open")) {
      expect(family.barrier?.trim().length ?? 0, family.id).toBeGreaterThan(20);
    }
  });

  test("the completeness check catches an empty family (self-test)", () => {
    const full = getFamily("accountant")!;
    expect(completenessProblems(full)).toEqual([]);
    const emptied = { ...full, taskVocabulary: [], newsTerms: [], typicalGaps: [] };
    expect(completenessProblems(emptied).length).toBeGreaterThan(0);
  });

  test("every family is finished: no drafts ship", () => {
    expect(drafts.map((family) => family.id)).toEqual([]);
  });

  test("drafts remaining", () => {
    const byField = new Map<string, string[]>();
    for (const family of drafts) byField.set(family.field, [...(byField.get(family.field) ?? []), family.id]);
    console.info(
      `career catalog: ${drafts.length} of ${CAREER_ROLE_FAMILIES.length} families are still drafts\n` +
        [...byField.entries()].map(([field, ids]) => `  ${field} (${ids.length}): ${ids.join(", ")}`).join("\n"),
    );
    expect(drafts.length + ready.length).toBe(CAREER_ROLE_FAMILIES.length);
  });
});
