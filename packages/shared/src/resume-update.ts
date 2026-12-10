import { normalizeForGrounding } from "./career-map";

/**
 * Résumé updater guards (build spec §4, 2026-12-10). Pure, no I/O.
 *
 * A model proposes, for one old résumé line, three fields: `postedAs` (what
 * postings call the task now), `updatedBullet` (the line in current wording)
 * and `expectedTool` (a tool or skill postings expect). Each field is kept only
 * when it passes every guard that applies to it; a failing field is dropped and
 * the row survives. The same guards serve the Career Map and the free public
 * résumé-updater tool, so the API knows nothing about maps: the person's own
 * line(s), the proposed fields and the allowed vocabulary go in; the cleaned
 * fields and a list of what was dropped, and why, come out.
 *
 * The five guards:
 *   1. no number (or "N years") that is not in the person's line(s);
 *   2. at least 50% of `updatedBullet`'s content words appear in the line(s) plus `before`;
 *   3. leadership/scale verbs (led, managed, owned, headed, built, automated,
 *      launched, scaled) only when the line(s) use the same verb;
 *   4. no AI word unless the line(s) have one;
 *   5. `postedAs` and `expectedTool` match the allowed vocabulary after normalisation.
 */

// ---------------------------------------------------------------------------
// Guard 2: content-word overlap (shared with the proof site draft check)
// ---------------------------------------------------------------------------

const STOP_WORDS = new Set(["a", "an", "the", "and", "or", "of", "to", "for", "in", "on", "with", "at", "by", "from", "into", "as", "is", "my", "i"]);

/** Lower-cased content words: punctuation dropped, stop words and 1-letter words removed. */
export function contentWords(text: string): string[] {
  return normalizeForGrounding(typeof text === "string" ? text : "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
}

/** Share (0..1) of `candidate`'s content words that also appear in `reference`. 0 when `candidate` has none. */
export function overlapRatio(candidate: string, reference: string): number {
  const words = contentWords(candidate);
  if (!words.length) return 0;
  const ref = new Set(contentWords(reference));
  return words.filter((word) => ref.has(word)).length / words.length;
}

export const RESUME_UPDATE_MIN_OVERLAP = 0.5;

// ---------------------------------------------------------------------------
// Guard 1: numbers
// ---------------------------------------------------------------------------

const NUMBER_WORD_VALUES: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100, hundreds: 100, thousand: 1000, thousands: 1000, million: 1_000_000, millions: 1_000_000,
  billion: 1_000_000_000, billions: 1_000_000_000, dozen: 12, dozens: 12,
};
// "one" is left out on purpose: "one of", "one-on-one" and "no one" are not quantities.
const NUMBER_WORD_PATTERN = new RegExp(`(?<![\\p{L}\\p{N}])(${Object.keys(NUMBER_WORD_VALUES).join("|")})(?![\\p{L}\\p{N}])`, "giu");

function digitRuns(text: string): string[] {
  const matches = text.match(/\d+(?:[.,]\d+)*/g) ?? [];
  return matches.map((entry) => entry.replace(/,(?=\d{3}\b)/g, "").replace(/,/g, "."));
}

function allowedNumbers(evidence: string): { digits: Set<string>; words: Set<string> } {
  const digits = new Set<string>();
  for (const value of digitRuns(evidence)) {
    digits.add(value);
    for (const part of value.split(".")) digits.add(part);
  }
  for (const match of evidence.match(/\d+/g) ?? []) digits.add(match);
  const words = new Set<string>();
  for (const match of evidence.matchAll(NUMBER_WORD_PATTERN)) {
    const word = match[1]!.toLowerCase();
    words.add(word);
    digits.add(String(NUMBER_WORD_VALUES[word]));
  }
  return { digits, words };
}

/**
 * Numbers in `text` (digits, and number words such as "five" or "million") that
 * the evidence does not contain. "4" and "four" count as the same number, so a
 * faithful reword of "Planned four launches" may say "4". A "7 years" the line
 * does not state is caught here too.
 */
export function findNewNumbers(text: string, evidence: string): string[] {
  if (typeof text !== "string" || !text) return [];
  const allowed = allowedNumbers(typeof evidence === "string" ? evidence : "");
  const found: string[] = [];
  for (const value of digitRuns(text)) if (!allowed.digits.has(value)) found.push(value);
  for (const match of text.matchAll(NUMBER_WORD_PATTERN)) {
    const word = match[1]!.toLowerCase();
    if (!allowed.words.has(word) && !allowed.digits.has(String(NUMBER_WORD_VALUES[word]))) found.push(match[1]!);
  }
  return found;
}

// ---------------------------------------------------------------------------
// Guard: no product, employer or place name the line does not have
// ---------------------------------------------------------------------------

const NAME_TOKEN = /(?<![A-Za-z0-9])[A-Za-z][A-Za-z0-9+#]*(?:[.\-'][A-Za-z0-9+#]+)*/g;

/**
 * Words written like a name (a capital letter anywhere, when the word does not
 * open the text or a sentence) that the evidence does not contain in any
 * letter case. A rewrite may not bring in a tool, employer or place: tools go
 * in `expectedTool`, labelled as what postings ask for.
 */
export function findNewNames(text: string, evidence: string): string[] {
  if (typeof text !== "string" || !text) return [];
  const known = new Set((typeof evidence === "string" ? evidence : "").toLowerCase().match(/[a-z0-9+#]+/g) ?? []);
  const found: string[] = [];
  for (const match of text.matchAll(NAME_TOKEN)) {
    const word = match[0];
    if (word === "I" || !/[A-Z]/.test(word)) continue;
    const before = text.slice(0, match.index).trimEnd();
    const opensSentence = before === "" || /[.!?:;\u2022]$/.test(before);
    const onlyLeadingCapital = /^[A-Z][a-z0-9+#.\-']*$/.test(word);
    if (opensSentence && onlyLeadingCapital) continue;
    const parts = word.toLowerCase().match(/[a-z0-9+#]+/g) ?? [];
    if (parts.every((part) => known.has(part))) continue;
    if (!found.includes(word)) found.push(word);
  }
  return found;
}

// ---------------------------------------------------------------------------
// Guard 3: leadership and scale verbs
// ---------------------------------------------------------------------------

/** Verb (by stem) and every form of it that counts, nouns included ("manager", "ownership"). */
const LEADERSHIP_FORMS: Record<string, readonly string[]> = {
  lead: ["lead", "leads", "leading", "led", "leader", "leaders", "leadership"],
  manage: ["manage", "manages", "managing", "managed", "management", "manager", "managers"],
  // Bare "own" is left out: "their own", "on my own" are not ownership claims.
  own: ["owns", "owning", "owned", "owner", "owners", "ownership"],
  head: ["headed", "heading", "head of", "heads up"],
  build: ["build", "builds", "building", "built", "builder", "builders"],
  automate: ["automate", "automates", "automating", "automated", "automation", "automations"],
  launch: ["launch", "launches", "launching", "launched"],
  scale: ["scale", "scales", "scaling", "scaled"],
};

/** The leadership/scale verbs guard 3 watches, in their base form. */
export const LEADERSHIP_VERBS: readonly string[] = Object.keys(LEADERSHIP_FORMS);

const LEADERSHIP_PATTERNS = Object.entries(LEADERSHIP_FORMS).map(
  ([stem, forms]) => [stem, new RegExp(`(?<![\\p{L}\\p{N}])(?:${forms.map((form) => form.replace(/ /g, "\\s+")).join("|")})(?![\\p{L}\\p{N}])`, "iu")] as const,
);

/**
 * Leadership or scale verbs (led, managed, owned, headed, built, automated,
 * launched, scaled, in any form) that appear in `text` but in no form in the
 * evidence. Returns the base verbs, e.g. ["lead", "automate"].
 */
export function findNewLeadershipVerbs(text: string, evidence: string): string[] {
  if (typeof text !== "string" || !text) return [];
  const source = typeof evidence === "string" ? evidence : "";
  return LEADERSHIP_PATTERNS.filter(([, pattern]) => pattern.test(text) && !pattern.test(source)).map(([stem]) => stem);
}

// ---------------------------------------------------------------------------
// Guard 4: AI words
// ---------------------------------------------------------------------------

const AI_WORD_SOURCE =
  "ai|a\\.i\\.|ai-powered|ai-assisted|ai-driven|artificial intelligence|machine learning|machine-learning|ml|deep learning|llms?|gpt(?:-?\\d)?|chatgpt|openai|claude|gemini|copilot|genai|gen ai|generative|large language models?|language models?|nlp|natural language processing|neural networks?|chatbots?|prompts?|prompt engineering|midjourney|stable diffusion|dall-?e|rlhf";
const AI_WORD_PATTERN = new RegExp(`(?<![\\p{L}\\p{N}])(?:${AI_WORD_SOURCE})(?![\\p{L}\\p{N}])`, "iu");
const AI_WORD_PATTERN_GLOBAL = new RegExp(AI_WORD_PATTERN.source, "giu");

/** True when the text names AI or machine-learning work (AI, ML, LLM, ChatGPT, generative, prompts...). */
export function hasAiWord(text: string): boolean {
  return typeof text === "string" && AI_WORD_PATTERN.test(text);
}

/** AI words in `text` when the evidence has none; empty when the evidence itself mentions AI. */
export function findNewAiWords(text: string, evidence: string): string[] {
  if (typeof text !== "string" || !text || hasAiWord(evidence)) return [];
  return Array.from(new Set(Array.from(text.matchAll(AI_WORD_PATTERN_GLOBAL), (match) => match[0])));
}

// ---------------------------------------------------------------------------
// Guard 5: closed vocabulary
// ---------------------------------------------------------------------------

function vocabularyKey(value: string): string {
  return normalizeForGrounding(value)
    .replace(/[^\p{L}\p{N}+#.\s-]/gu, " ")
    .replace(/[.\s-]+$/g, "")
    .replace(/^[.\s-]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The allowed term that `value` names (case, spacing, quotes and trailing
 * punctuation folded), spelled as the vocabulary spells it; null when it names none.
 */
export function matchVocabularyTerm(value: unknown, allowed: readonly string[]): string | null {
  if (typeof value !== "string") return null;
  const key = vocabularyKey(value);
  if (!key) return null;
  for (const term of allowed) if (typeof term === "string" && vocabularyKey(term) === key) return term;
  return null;
}

// ---------------------------------------------------------------------------
// The combined check
// ---------------------------------------------------------------------------

/** What the updater may choose from: the `taskVocabulary` entries of the chosen role families. */
export type ResumeUpdateVocabularyEntry = { postedAs: string; expectedTools: readonly string[] };

export type ResumeUpdateFields = { postedAs?: string; updatedBullet?: string; expectedTool?: string };

export type ResumeUpdateGuardName =
  | "shape"
  | "new-number"
  | "new-name"
  | "low-overlap"
  | "leadership-verb"
  | "ai-word"
  | "not-in-vocabulary"
  | "lost-number"
  | "same-wording";

/** True when `text` is `original` word for word with something tacked on the end ("… as part of omnichannel support"). */
export function onlyAppends(text: string, original: string): boolean {
  const norm = (value: string) => (typeof value === "string" ? value : "").toLowerCase().replace(/[^a-z0-9+#]+/g, " ").trim();
  const base = norm(original);
  return base !== "" && norm(text).startsWith(`${base} `);
}

/** True when two lines use the same words in the same order, ignoring case and punctuation. */
export function sameWords(a: string, b: string): boolean {
  const norm = (value: string) => (typeof value === "string" ? value : "").toLowerCase().replace(/[^a-z0-9+#]+/g, " ").trim();
  return norm(a) !== "" && norm(a) === norm(b);
}

export type ResumeUpdateDrop = { field: keyof ResumeUpdateFields; guard: ResumeUpdateGuardName; detail: string };

export type ResumeUpdateResult = { fields: ResumeUpdateFields; dropped: ResumeUpdateDrop[] };

export const RESUME_UPDATE_LIMITS = {
  postedAs: { min: 3, max: 60 },
  updatedBullet: { min: 8, max: 200 },
  expectedTool: { min: 2, max: 60 },
} as const;

export function resumeUpdateVocabulary(entries: readonly ResumeUpdateVocabularyEntry[]): { postedAs: string[]; expectedTools: string[] } {
  const postedAs = new Set<string>();
  const expectedTools = new Set<string>();
  for (const entry of entries) {
    if (!entry) continue;
    if (typeof entry.postedAs === "string" && entry.postedAs.trim()) postedAs.add(entry.postedAs.trim());
    for (const tool of entry.expectedTools ?? []) if (typeof tool === "string" && tool.trim()) expectedTools.add(tool.trim());
  }
  return { postedAs: [...postedAs], expectedTools: [...expectedTools] };
}

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  return text || null;
}

/**
 * Runs the five guards over one proposed update. `lines` is what the person
 * wrote (one line, or the few lines the update rewrites); `before` is an
 * optional plain restatement of it that only widens the overlap reference.
 * Fields absent from `proposed` are simply absent from the result.
 */
export function guardResumeUpdate(input: {
  lines: string | readonly string[];
  before?: string | null;
  proposed: { postedAs?: unknown; updatedBullet?: unknown; expectedTool?: unknown };
  vocabulary: readonly ResumeUpdateVocabularyEntry[];
}): ResumeUpdateResult {
  const evidence = (Array.isArray(input.lines) ? input.lines : [input.lines]).filter((line): line is string => typeof line === "string").join("\n");
  const before = typeof input.before === "string" ? input.before : "";
  const vocabulary = resumeUpdateVocabulary(input.vocabulary ?? []);
  const fields: ResumeUpdateFields = {};
  const dropped: ResumeUpdateDrop[] = [];
  const drop = (field: keyof ResumeUpdateFields, guard: ResumeUpdateGuardName, detail: string) => dropped.push({ field, guard, detail });

  const withinLimits = (field: keyof ResumeUpdateFields, value: string | null): value is string => {
    if (value === null) return false;
    const { min, max } = RESUME_UPDATE_LIMITS[field];
    if (value.length < min || value.length > max) {
      drop(field, "shape", `${field} must be ${min}-${max} characters`);
      return false;
    }
    return true;
  };

  // postedAs and expectedTool: closed lists only (guard 5).
  for (const [field, allowed] of [["postedAs", vocabulary.postedAs], ["expectedTool", vocabulary.expectedTools]] as const) {
    const raw = input.proposed?.[field];
    if (raw === undefined || raw === null || raw === "") continue;
    const value = cleanText(raw);
    if (!withinLimits(field, value)) continue;
    const match = matchVocabularyTerm(value, allowed);
    if (!match) {
      drop(field, "not-in-vocabulary", `"${value}" is not in the allowed vocabulary`);
      continue;
    }
    fields[field] = match;
  }

  // updatedBullet: guards 1-4.
  const rawBullet = input.proposed?.updatedBullet;
  if (rawBullet !== undefined && rawBullet !== null && rawBullet !== "") {
    const bullet = cleanText(rawBullet);
    if (withinLimits("updatedBullet", bullet)) {
      // The current term is vetted catalog wording, so its own words, numbers
      // ("three-way matching") and names ("CSAT") are not additions.
      const problems = checkRewrittenLine(bullet, evidence, before, fields.postedAs ?? "");
      // The line being reworded: the stated "before" when there is one, else the quoted evidence.
      const original = before || evidence;
      const lost = findNewNumbers(original, bullet);
      if (lost.length) problems.push({ guard: "lost-number", detail: `leaves out ${lost.join(", ")}, which the line states` });
      // Saying the same words back is not an update; nothing is shown for it.
      if (!problems.length && (sameWords(bullet, original) || sameWords(bullet, evidence) || onlyAppends(bullet, evidence.length >= before.length ? evidence : before))) {
        problems.push({ guard: "same-wording", detail: "repeats the line as written" });
      }
      if (problems.length) for (const problem of problems) drop("updatedBullet", problem.guard, problem.detail);
      else fields.updatedBullet = bullet;
    }
  }

  return { fields, dropped };
}

/** Guards 1-4 for a rewritten line. Empty when it may be shown. */
export function checkRewrittenLine(text: string, evidence: string, before = "", currentTerm = ""): Array<{ guard: ResumeUpdateGuardName; detail: string }> {
  const problems: Array<{ guard: ResumeUpdateGuardName; detail: string }> = [];
  const numbers = findNewNumbers(text, `${evidence} ${currentTerm}`);
  if (numbers.length) problems.push({ guard: "new-number", detail: `uses ${numbers.join(", ")}, which the line does not` });
  const names = findNewNames(text, `${evidence} ${before} ${currentTerm}`);
  if (names.length) problems.push({ guard: "new-name", detail: `names ${names.join(", ")}, which the line does not` });
  const ratio = overlapRatio(text, `${evidence} ${before} ${currentTerm}`);
  if (ratio < RESUME_UPDATE_MIN_OVERLAP) problems.push({ guard: "low-overlap", detail: `shares ${Math.round(ratio * 100)}% of its words with the line (needs ${RESUME_UPDATE_MIN_OVERLAP * 100}%)` });
  problems.push(...checkClaimWords(text, evidence));
  return problems;
}

/**
 * Guards 3 and 4 alone, for text that names a direction rather than rewording
 * the line (the Career Map's `now` field): no leadership/scale verb and no AI
 * word the evidence does not have.
 */
export function checkClaimWords(text: string, evidence: string): Array<{ guard: ResumeUpdateGuardName; detail: string }> {
  const problems: Array<{ guard: ResumeUpdateGuardName; detail: string }> = [];
  const verbs = findNewLeadershipVerbs(text, evidence);
  if (verbs.length) problems.push({ guard: "leadership-verb", detail: `says "${verbs.join('", "')}", which the line does not` });
  const aiWords = findNewAiWords(text, evidence);
  if (aiWords.length) problems.push({ guard: "ai-word", detail: `mentions "${aiWords.join('", "')}", but the line never mentions AI` });
  return problems;
}
