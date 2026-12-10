import { describe, expect, test } from "vitest";
import { CAREER_ROLE_FAMILIES, displayHeadline, formatPostingCount, getFamily, type CareerRoleFamily } from "@aitutor/shared";
import { RESUME_UPDATER_MAX_FAMILIES, pickResumeUpdaterFamilies, toFamilyView } from "@/lib/resume-updater/families";
import {
  RESUME_UPDATER_MAX_INPUT_CHARS,
  RESUME_UPDATER_MAX_LINE_CHARS,
  RESUME_UPDATER_MAX_TITLE_CHARS,
  parseResumeUpdaterInput,
  type ResumeUpdaterLine,
} from "@/lib/resume-updater/input";
import { buildResumeUpdaterPrompt } from "@/lib/resume-updater/prompt";
import { evaluateResumeUpdaterOutput, findAddedTools, sameWords } from "@/lib/resume-updater/evaluate";

const SUPPORT = getFamily("customer-support-specialist")!;
const SUPPORT_ENTRY = SUPPORT.taskVocabulary[0]!;
const LINE = "Answered customer calls and emails about orders";

function lines(...texts: string[]): ResumeUpdaterLine[] {
  return texts.map((text, position) => ({ index: position + 1, text, truncated: false }));
}

function answer(entries: unknown[]) {
  return JSON.stringify({ lines: entries });
}

describe("résumé updater input", () => {
  test("trims, drops empty lines and bullet marks, keeps order", () => {
    const result = parseResumeUpdaterInput({ text: "\n  • Answered calls  \n\n- Logged each call\n*  Filed reports\n", title: "  Customer   Service Rep " });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lines.map((line) => line.text)).toEqual(["Answered calls", "Logged each call", "Filed reports"]);
    expect(result.lines.map((line) => line.index)).toEqual([1, 2, 3]);
    expect(result.title).toBe("Customer Service Rep");
  });

  test("13 lines are refused with a clear message, never silently dropped", () => {
    const text = Array.from({ length: 13 }, (_, i) => `Task number ${i + 1}`).join("\n");
    const result = parseResumeUpdaterInput({ text });
    expect(result).toMatchObject({ ok: false, code: "RESUME_UPDATER_TOO_MANY_LINES" });
    if (result.ok) return;
    expect(result.message).toContain("12");
    expect(result.message).toContain("13");
    expect(parseResumeUpdaterInput({ text: Array.from({ length: 12 }, (_, i) => `Task ${i}`).join("\n") }).ok).toBe(true);
  });

  test("a long line is capped at 300 characters and marked", () => {
    const result = parseResumeUpdaterInput({ text: `Answered calls ${"x".repeat(400)}` });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lines[0]!.text.length).toBeLessThanOrEqual(RESUME_UPDATER_MAX_LINE_CHARS);
    expect(result.lines[0]!.truncated).toBe(true);
  });

  test("input over 4,000 characters, empty input, and a long title", () => {
    expect(parseResumeUpdaterInput({ text: "a".repeat(RESUME_UPDATER_MAX_INPUT_CHARS + 1) })).toMatchObject({ ok: false, code: "RESUME_UPDATER_TOO_LONG" });
    expect(parseResumeUpdaterInput({ text: " \n \n" })).toMatchObject({ ok: false, code: "RESUME_UPDATER_EMPTY" });
    const titled = parseResumeUpdaterInput({ text: "Answered calls", title: "T".repeat(200) });
    expect(titled.ok && titled.title?.length).toBe(RESUME_UPDATER_MAX_TITLE_CHARS);
  });
});

describe("résumé updater family picking", () => {
  test("a posted title picks its family first", () => {
    const picked = pickResumeUpdaterFamilies({ lines: ["Reconciled bank statements every month"], title: "Customer Service Representative" });
    expect(picked[0]?.id).toBe("customer-support-specialist");
    expect(picked.length).toBeLessThanOrEqual(RESUME_UPDATER_MAX_FAMILIES);
  });

  test("without a title the scorer picks from the lines, at most three, each with vocabulary", () => {
    const picked = pickResumeUpdaterFamilies({ lines: ["Answered 60+ customer calls a day and logged each one", "Resolved customer complaints"] });
    expect(picked.length).toBeGreaterThan(0);
    expect(picked.length).toBeLessThanOrEqual(3);
    expect(picked.map((family) => family.id)).toContain("customer-support-specialist");
    for (const family of picked) {
      expect(family.taskVocabulary.length).toBeGreaterThan(0);
      expect(displayHeadline(family)).not.toBeNull();
    }
  });

  test("nothing scores: no families", () => {
    expect(pickResumeUpdaterFamilies({ lines: ["Walked the dog"] })).toEqual([]);
    expect(pickResumeUpdaterFamilies({ lines: ["Walked the dog"], title: "Zzyzx wrangler" })).toEqual([]);
  });

  test("the family view links to the role page and carries the dated count label", () => {
    const view = toFamilyView(SUPPORT);
    expect(view.url).toBe("/roles/customer-support-specialist");
    expect(view.headline).toBe(displayHeadline(SUPPORT));
    expect(view.countLabel).toBe(formatPostingCount(view.headline)?.label ?? null);
    if (view.countLabel) expect(view.countLabel).toMatch(/US postings .* last 30 days \(checked /);
  });
});

describe("résumé updater prompt", () => {
  test("contains the numbered lines, the rules and only the chosen families' vocabulary", () => {
    const prompt = buildResumeUpdaterPrompt({ lines: lines(LINE, "Logged each call"), families: [SUPPORT] });
    expect(prompt).toContain(`1. ${LINE}`);
    expect(prompt).toContain("2. Logged each call");
    for (const entry of SUPPORT.taskVocabulary) expect(prompt).toContain(JSON.stringify(entry.postedAs));
    // whatChanged is shown from the catalog, never sent to (or taken from) the model.
    expect(prompt).not.toContain(SUPPORT_ENTRY.whatChanged);
    const others = CAREER_ROLE_FAMILIES.filter((family) => family.id !== SUPPORT.id);
    for (const family of others) {
      expect(prompt).not.toContain(`"familyId":"${family.id}"`);
      for (const entry of family.taskVocabulary) {
        if (!SUPPORT.taskVocabulary.some((own) => own.postedAs === entry.postedAs)) expect(prompt).not.toContain(JSON.stringify(entry.postedAs));
      }
    }
    expect(prompt).toMatch(/MUST contain termUsed/);
    expect(prompt).toMatch(/no tool, no number, no scope/);
    expect(prompt).toMatch(/seniority/);
    expect(prompt).toMatch(/no AI use/);
    expect(prompt).toMatch(/noMatch/);
  });
});

describe("résumé updater validation", () => {
  const input = { lines: lines(LINE), families: [SUPPORT] as CareerRoleFamily[] };
  const good = {
    line: 1,
    familyId: SUPPORT.id,
    postedAs: SUPPORT_ENTRY.postedAs,
    updatedBullet: "Handled customer calls and emails about orders across phone and email channels",
    expectedTool: SUPPORT_ENTRY.expectedTools[0],
  };

  test("a faithful answer keeps every field, and whatChanged comes from the catalog", () => {
    const result = evaluateResumeUpdaterOutput(answer([{ ...good, whatChanged: "MODEL TEXT" }]), input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const match = result.rows[0]!.match!;
    expect(result.rows[0]!.original).toBe(LINE);
    expect(match.postedAs).toBe(SUPPORT_ENTRY.postedAs);
    expect(match.updatedBullet).toBe(good.updatedBullet);
    expect(match.expectedTool).toBe(SUPPORT_ENTRY.expectedTools[0]);
    expect(match.whatChanged).toBe(SUPPORT_ENTRY.whatChanged);
    expect(match.family.id).toBe(SUPPORT.id);
    expect(JSON.stringify(result)).not.toContain("MODEL TEXT");
  });

  test.each([
    ["a new number", "Answered 60 customer calls and emails about orders"],
    ["a leadership verb", "Led customer calls and emails about orders"],
    ["an AI word", "Answered customer calls and emails about orders using AI"],
    ["unrelated wording", "Delivered omnichannel stakeholder excellence strategies"],
  ])("a bullet with %s is dropped, never returned, and the row survives", (_label, bullet) => {
    const result = evaluateResumeUpdaterOutput(answer([{ ...good, updatedBullet: bullet }]), input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows[0]!.match?.postedAs).toBe(SUPPORT_ENTRY.postedAs);
    expect(result.rows[0]!.match?.updatedBullet).toBeNull();
    expect(JSON.stringify(result)).not.toContain(bullet);
    expect(result.dropped).toBeGreaterThan(0);
  });

  test("a bullet that adds a tool from the vocabulary is dropped; a tool the line already names is kept", () => {
    const tool = SUPPORT_ENTRY.expectedTools[0]!;
    const added = `Answered customer calls and emails about orders in ${tool}`;
    const result = evaluateResumeUpdaterOutput(answer([{ ...good, updatedBullet: added }]), input);
    expect(result.ok && result.rows[0]!.match?.updatedBullet).toBeNull();
    expect(JSON.stringify(result)).not.toContain(added);
    const own = { lines: lines(`Answered customer calls and emails about orders in ${tool}`), families: [SUPPORT] };
    const kept = evaluateResumeUpdaterOutput(answer([{ ...good, updatedBullet: `Answered customer calls and order emails in ${tool}` }]), own);
    expect(kept.ok && kept.rows[0]!.match?.updatedBullet).toBe(`Answered customer calls and order emails in ${tool}`);
    expect(findAddedTools("Logged tickets in C++", "Logged tickets", ["C++", ""])).toEqual(["C++"]);
  });

  test("an off-list tool is dropped and never returned; the matched task's own first tool is shown instead", () => {
    const result = evaluateResumeUpdaterOutput(answer([{ ...good, expectedTool: "Kubernetes" }]), input);
    expect(result.ok && result.rows[0]!.match?.expectedTool).toBe(SUPPORT_ENTRY.expectedTools[0]);
    expect(result.ok && result.dropped).toBeGreaterThan(0);
    expect(JSON.stringify(result)).not.toContain("Kubernetes");
  });

  test("no tool from the model still shows the matched task's first tool (catalog data, not a claim)", () => {
    const { expectedTool: _omit, ...withoutTool } = good as Record<string, unknown>;
    const result = evaluateResumeUpdaterOutput(answer([withoutTool]), input);
    expect(result.ok && result.rows[0]!.match?.expectedTool).toBe(SUPPORT_ENTRY.expectedTools[0]);
  });

  test("a rewrite that loses a number the person wrote is not shown", () => {
    const withNumber = { lines: lines("Answered 60+ customer calls a day and logged each one"), families: [SUPPORT] };
    const result = evaluateResumeUpdaterOutput(answer([{ ...good, updatedBullet: "Logged each customer call" }]), withNumber);
    expect(result.ok && result.rows[0]!.match?.updatedBullet).toBeNull();
    expect(result.ok && result.rows[0]!.match?.sameWording).toBeUndefined();
  });

  test("a rewrite that repeats the person's words is flagged as same wording, not shown as an update", () => {
    const text = "Answered customer calls and emails about orders";
    const result = evaluateResumeUpdaterOutput(answer([{ ...good, updatedBullet: "answered customer calls and emails about orders." }]), {
      lines: lines(text),
      families: [SUPPORT],
    });
    expect(result.ok && result.rows[0]!.match?.updatedBullet).toBeNull();
    expect(result.ok && result.rows[0]!.match?.sameWording).toBe(true);
    expect(sameWords("Ran the till", "ran the till!")).toBe(true);
    expect(sameWords("Ran the till", "Ran the tills")).toBe(false);
  });

  test("a tool from another task of the same family is dropped (must belong to the matched task)", () => {
    const other = SUPPORT.taskVocabulary.flatMap((entry) => entry.expectedTools).find((tool) => !SUPPORT_ENTRY.expectedTools.includes(tool));
    if (!other) return;
    const result = evaluateResumeUpdaterOutput(answer([{ ...good, expectedTool: other }]), input);
    expect(result.ok && result.rows[0]!.match?.expectedTool).toBe(SUPPORT_ENTRY.expectedTools[0]);
    expect(result.ok && result.rows[0]!.match?.expectedTool).not.toBe(other);
  });

  test("postedAs outside the vocabulary makes the line 'no clear match' with nothing else", () => {
    const result = evaluateResumeUpdaterOutput(answer([{ ...good, postedAs: "customer happiness ninja" }]), input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows[0]).toEqual({ index: 1, original: LINE, truncated: false, match: null });
    expect(JSON.stringify(result)).not.toContain(good.updatedBullet);
  });

  test("postedAs from a family that was not chosen is no match", () => {
    const outsider = CAREER_ROLE_FAMILIES.find((family) => family.id !== SUPPORT.id && family.taskVocabulary.length)!;
    const result = evaluateResumeUpdaterOutput(answer([{ ...good, familyId: outsider.id, postedAs: outsider.taskVocabulary[0]!.postedAs }]), input);
    expect(result.ok && result.rows[0]!.match).toBeNull();
  });

  test("noMatch, a missing line and a wrong family id", () => {
    const two = { lines: lines(LINE, "Walked the dog"), families: [SUPPORT] };
    const result = evaluateResumeUpdaterOutput(answer([{ ...good, familyId: "made-up" }]), two);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // A wrong family id is resolved by the postedAs within the chosen families.
    expect(result.rows[0]!.match?.family.id).toBe(SUPPORT.id);
    expect(result.rows[1]!.match).toBeNull();
    const none = evaluateResumeUpdaterOutput(answer([{ line: 1, noMatch: true }]), input);
    expect(none.ok && none.rows[0]!.match).toBeNull();
  });

  test("invalid JSON and a missing lines array are invalid (retried by the caller)", () => {
    expect(evaluateResumeUpdaterOutput("not json at all", input).ok).toBe(false);
    expect(evaluateResumeUpdaterOutput(JSON.stringify({ rows: [] }), input).ok).toBe(false);
    expect(evaluateResumeUpdaterOutput(answer([{ line: 9, noMatch: true }]), input).ok).toBe(false);
    expect(evaluateResumeUpdaterOutput("```json\n" + answer([good]) + "\n```", input).ok).toBe(true);
  });
});
