import { guardResumeUpdate, matchVocabularyTerm, type CareerRoleFamily, type TaskVocabularyEntry } from "@aitutor/shared";
import { chosenVocabulary, toFamilyView, type ResumeUpdaterFamilyView } from "./families";
import type { ResumeUpdaterLine } from "./input";

/**
 * Validation of one model answer. Pure, no network.
 *
 * Structural problems (not JSON, no `lines` array, no usable entry) make the
 * answer invalid, which the caller retries once. Content problems never do:
 * each line's proposed task and tool run through `guardResumeUpdate` (closed
 * vocabulary), a field that fails is dropped and the row survives. A line whose
 * `postedAs` is missing or dropped is "no clear match".
 *
 * Nothing the model writes is returned as text: the task name, the tool and
 * `whatChanged` are all spelled as the catalog spells them, and the person's
 * line is echoed as they wrote it. A reworded line, if the model sends one
 * anyway, is ignored.
 */

export type ResumeUpdaterMatch = {
  /** What postings call the task now, spelled as the catalog spells it. */
  postedAs: string;
  /** A tool or skill postings for this task ask for (an expectation, not a claim); null when the task lists none. */
  expectedTool: string | null;
  /** From the catalog entry. */
  whatChanged: string;
  /** The job title the task belongs to, with its dated posting count. */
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
      // Only the task and the tool: any reworded line in the answer is ignored.
      proposed: { postedAs: entry.postedAs, expectedTool: entry.expectedTool },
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

    return {
      ...base,
      match: {
        postedAs: found.entry.postedAs,
        expectedTool,
        whatChanged: found.entry.whatChanged,
        family: viewOf(found.family),
      },
    };
  });

  return { ok: true, rows, dropped };
}
