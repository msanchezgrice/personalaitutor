import { guardResumeUpdate, matchVocabularyTerm, type CareerRoleFamily, type TaskVocabularyEntry } from "@aitutor/shared";
import { chosenVocabulary, toFamilyView, type ResumeUpdaterFamilyView } from "./families";
import type { ResumeUpdaterLine } from "./input";

/**
 * Validation of one model answer. Pure, no network.
 *
 * Structural problems (not JSON, no `lines` array, no usable entry) make the
 * answer invalid, which the caller retries once. Content problems never do:
 * each line runs through `guardResumeUpdate`, a field that fails a guard is
 * dropped and the row survives. A line whose `postedAs` is missing or dropped
 * is "no clear match" and carries nothing but the person's own line, so a
 * rewritten line is only ever returned next to a task from the catalog.
 * `whatChanged` comes from the matched catalog entry, never from the model.
 */

export type ResumeUpdaterMatch = {
  /** What postings call the task now, spelled as the catalog spells it. */
  postedAs: string;
  /** The person's line in current wording; null when the model's version failed a guard. */
  updatedBullet: string | null;
  /** A tool or skill postings for this task ask for (an expectation, not a claim); null when none passed. */
  expectedTool: string | null;
  /** Set when the model's version repeated the person's own words, so no rewording is shown. */
  sameWording?: true;
  /** From the catalog entry. */
  whatChanged: string;
  family: ResumeUpdaterFamilyView;
};

export type ResumeUpdaterRow = {
  index: number;
  /** The person's line, echoed back. */
  original: string;
  truncated: boolean;
  /** null = no clear match. */
  match: ResumeUpdaterMatch | null;
};

export type ResumeUpdaterEvaluation =
  | { ok: true; rows: ResumeUpdaterRow[]; dropped: number }
  | { ok: false; problems: string[] };

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```[a-z]*\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1]!.trim() : trimmed;
}

function parseJsonLoose(raw: string): unknown {
  const cleaned = stripCodeFences(raw);
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return undefined;
      }
    }
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Tools from the chosen vocabulary that the rewritten line names but the
 * person's line does not. The shared guards check numbers, overlap,
 * leadership verbs and AI words, not tool names, and a short line can absorb
 * one added tool and still pass the overlap check ("in Zendesk").
 */
export { sameWords } from "@aitutor/shared";

export function findAddedTools(bullet: string, line: string, tools: readonly string[]): string[] {
  const found: string[] = [];
  for (const tool of new Set(tools)) {
    if (!tool.trim()) continue;
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(tool.trim())}(?![\\p{L}\\p{N}])`, "iu");
    if (pattern.test(bullet) && !pattern.test(line)) found.push(tool);
  }
  return found;
}

function lineNumber(value: unknown): number | null {
  const number = typeof value === "string" ? Number(value.trim()) : value;
  return typeof number === "number" && Number.isInteger(number) ? number : null;
}

/**
 * The catalog entry the proposed `postedAs` names: within the stated family
 * first, then within the other chosen families. Null when it names none.
 */
function findEntry(
  proposedFamilyId: unknown,
  proposedPostedAs: unknown,
  families: readonly CareerRoleFamily[],
): { family: CareerRoleFamily; entry: TaskVocabularyEntry } | null {
  const all = chosenVocabulary(families);
  const stated = typeof proposedFamilyId === "string" ? proposedFamilyId.trim().toLowerCase() : "";
  const ordered = [...all.filter((item) => item.family.id === stated), ...all.filter((item) => item.family.id !== stated)];
  for (const item of ordered) {
    if (matchVocabularyTerm(proposedPostedAs, [item.entry.postedAs])) return item;
  }
  return null;
}

export function evaluateResumeUpdaterOutput(
  raw: string,
  input: { lines: readonly ResumeUpdaterLine[]; families: readonly CareerRoleFamily[] },
): ResumeUpdaterEvaluation {
  const parsed = parseJsonLoose(raw);
  if (!isRecord(parsed)) return { ok: false, problems: ["the answer was not a JSON object"] };
  const entries = Array.isArray(parsed.lines) ? parsed.lines : null;
  if (!entries) return { ok: false, problems: ['the answer had no "lines" array'] };

  const byLine = new Map<number, Record<string, unknown>>();
  for (const entry of entries) {
    if (!isRecord(entry)) continue;
    const number = lineNumber(entry.line);
    if (number === null || byLine.has(number)) continue;
    if (!input.lines.some((line) => line.index === number)) continue;
    byLine.set(number, entry);
  }
  if (!byLine.size) return { ok: false, problems: ["no entry referred to a numbered line"] };

  const vocabulary = chosenVocabulary(input.families).map(({ entry }) => entry);
  let dropped = 0;
  const views = new Map<string, ResumeUpdaterFamilyView>();
  const viewOf = (family: CareerRoleFamily) => {
    let view = views.get(family.id);
    if (!view) {
      view = toFamilyView(family);
      views.set(family.id, view);
    }
    return view;
  };

  const rows: ResumeUpdaterRow[] = input.lines.map((line) => {
    const base = { index: line.index, original: line.text, truncated: line.truncated };
    const entry = byLine.get(line.index);
    if (!entry || entry.noMatch === true) return { ...base, match: null };

    const guarded = guardResumeUpdate({
      lines: line.text,
      proposed: { postedAs: entry.postedAs, updatedBullet: entry.updatedBullet, expectedTool: entry.expectedTool },
      vocabulary,
    });
    dropped += guarded.dropped.length;
    if (!guarded.fields.postedAs) return { ...base, match: null };

    const found = findEntry(entry.familyId, guarded.fields.postedAs, input.families);
    if (!found) return { ...base, match: null };

    // The tool must belong to the matched task, not just to any chosen family.
    // When the model names none (or one from another task), the task's first
    // listed tool is shown: it is catalog data about postings, not a claim
    // about the person.
    const chosenTool = guarded.fields.expectedTool ? matchVocabularyTerm(guarded.fields.expectedTool, found.entry.expectedTools) : null;
    if (guarded.fields.expectedTool && !chosenTool) dropped += 1;
    const expectedTool = chosenTool ?? found.entry.expectedTools[0] ?? null;

    let updatedBullet = guarded.fields.updatedBullet ?? null;
    if (updatedBullet && findAddedTools(updatedBullet, line.text, vocabulary.flatMap((item) => item.expectedTools)).length) {
      updatedBullet = null;
      dropped += 1;
    }
    // The shared guard already withholds a rewrite that only repeats the line.
    const sameWording = guarded.dropped.some((entry) => entry.field === "updatedBullet" && entry.guard === "same-wording");

    return {
      ...base,
      match: {
        postedAs: found.entry.postedAs,
        updatedBullet,
        expectedTool,
        ...(sameWording ? { sameWording: true as const } : {}),
        whatChanged: found.entry.whatChanged,
        family: viewOf(found.family),
      },
    };
  });

  return { ok: true, rows, dropped };
}
