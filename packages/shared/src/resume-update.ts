import { normalizeForGrounding } from "./career-map";

/**
 * Résumé lookup guards (build spec §4, 2026-12-10). Pure, no I/O.
 *
 * For one old résumé line a model may propose two fields: `postedAs` (what
 * postings call the task now) and `expectedTool` (a tool or skill postings
 * expect for it). Each is kept only when it names a term in the allowed
 * vocabulary; a failing field is dropped and the row survives. The same guard
 * serves the Career Map and the free public lookup tool.
 *
 * The person's line is never reworded. A reworded line (`updatedBullet`) was
 * asked for until 2026-12-10 and is no longer generated, checked or shown:
 * old work restated in newer vocabulary for employers to read is misleading.
 *
 * Helpers kept for other text checks:
 *   - numbers (or "N years") and names that are not in the person's line(s);
 *   - content-word overlap (shared with the proof site draft check);
 *   - leadership/scale verbs (led, managed, owned, headed, built, automated,
 *     launched, scaled) and AI words the line(s) do not use (`checkClaimWords`,
 *     used for the Career Map's `now` field).
 */

// ---------------------------------------------------------------------------
// Content-word overlap (shared with the proof site draft check)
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

// ---------------------------------------------------------------------------
// Numbers and names not in the line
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
// Leadership and scale verbs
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

/** The leadership/scale verbs checked, in their base form. */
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
// AI words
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
// Closed vocabulary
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

export type ResumeUpdateFields = { postedAs?: string; expectedTool?: string };

export type ResumeUpdateGuardName = "shape" | "leadership-verb" | "ai-word" | "not-in-vocabulary";

export type ResumeUpdateDrop = { field: keyof ResumeUpdateFields; guard: ResumeUpdateGuardName; detail: string };

export type ResumeUpdateResult = { fields: ResumeUpdateFields; dropped: ResumeUpdateDrop[] };

export const RESUME_UPDATE_LIMITS = {
  postedAs: { min: 3, max: 60 },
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
 * Checks one proposed lookup against the allowed vocabulary. `lines` and
 * `before` (what the person wrote, and a plain restatement of it) are accepted
 * for callers that pass them; the vocabulary check does not need them. Any
 * other proposed field, such as a reworded line, is ignored. Fields absent
 * from `proposed` are simply absent from the result.
 */
export function guardResumeUpdate(input: {
  lines: string | readonly string[];
  before?: string | null;
  proposed: { postedAs?: unknown; expectedTool?: unknown };
  vocabulary: readonly ResumeUpdateVocabularyEntry[];
}): ResumeUpdateResult {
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

  // postedAs and expectedTool: closed lists only.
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

  return { fields, dropped };
}

/**
 * For text that names a direction (the Career Map's `now` field): no
 * leadership/scale verb and no AI word the evidence does not have.
 */
export function checkClaimWords(text: string, evidence: string): Array<{ guard: ResumeUpdateGuardName; detail: string }> {
  const problems: Array<{ guard: ResumeUpdateGuardName; detail: string }> = [];
  const verbs = findNewLeadershipVerbs(text, evidence);
  if (verbs.length) problems.push({ guard: "leadership-verb", detail: `says "${verbs.join('", "')}", which the line does not` });
  const aiWords = findNewAiWords(text, evidence);
  if (aiWords.length) problems.push({ guard: "ai-word", detail: `mentions "${aiWords.join('", "')}", but the line never mentions AI` });
  return problems;
}
