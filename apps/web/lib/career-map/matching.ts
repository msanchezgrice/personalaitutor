import {
  CAREER_FIELDS,
  CAREER_ROLE_FAMILIES,
  POSTED_AS_MIN_POSTINGS,
  displayHeadline,
  findFamilyByTitle,
  getFamily,
  hasAiWord,
  isOfferable,
  postedTitles,
  relatedFamilies,
  scoreFamilies,
  type CareerRoleFamily,
  type FamilyTitleMatch,
} from "@aitutor/shared";

/**
 * Career Map matching (build spec §2, 2026-12-10). Pure and deterministic: no
 * model call, no I/O. generate.ts uses these to pick the candidate families
 * for the prompt and, after the model answers, to gate and label its choice.
 *
 *  - Candidates: the family of the person's own most recent title (and of
 *    other titles in their history), then the scorer's best families over the
 *    whole catalog, topped up with related families when the input is thin.
 *  - Gates, in code: a stretch family with a base job is primary only when the
 *    input shows that base job (own title or scorer) and, for AI-field
 *    families, AI or machine-learning work; an advanced family is primary only
 *    when the input matches its own signals strongly; at most one advanced
 *    family per map.
 */

/** Scorer points that count as "the input shows this base job" (one posted title or one specific phrase). */
export const BASE_MATCH_MIN_SCORE = 3;
/** Scorer points an advanced family needs on its own signals before it may be primary. */
export const ADVANCED_PRIMARY_MIN_SCORE = 8;
export const CAREER_MAP_CANDIDATE_LIMIT = 12;
export const CAREER_MAP_CANDIDATE_MIN = 8;
const SCORED_CANDIDATES = 10;
const MAX_HISTORY_TITLES = 3;
const MAX_TITLE_WORDS = 8;
const MAX_TITLE_LINE_CHARS = 120;

// ---------------------------------------------------------------------------
// Own titles
// ---------------------------------------------------------------------------

const DATE_TAIL = /\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(?:19|20)\d{2}\b.*$/i;

/** Pieces of one line that could be a job title: the line, and its parts split at commas, pipes, dashes, "at", "@" and parentheses. */
function titleSegments(line: string): string[] {
  const cleaned = line.replace(/^[\s\-–—•*·>#]+/, "").replace(/\s+/g, " ").trim();
  if (!cleaned || cleaned.length > MAX_TITLE_LINE_CHARS) return [];
  const withoutDates = cleaned.replace(DATE_TAIL, "").trim();
  const pieces = new Set<string>([cleaned, withoutDates]);
  for (const piece of withoutDates.split(/\s*(?:[,|•·:;()[\]]|\s[–—-]\s|\s@\s|\bat\b|\bfor\b)\s*/i)) {
    const trimmed = piece
      .trim()
      // "I was a QA tester", "I'm currently a senior paralegal", "Worked as an accountant"
      .replace(/^(?:(?:i|i've|i have)\s+)?(?:am|was|'m|’m|been|have been|worked as|work as|currently|now|still|\s)*\s*(?:an?|the)\s+/i, "")
      .trim();
    if (trimmed) pieces.add(trimmed);
  }
  return [...pieces].filter((piece) => {
    const words = piece.split(/\s+/).length;
    return words >= 1 && words <= MAX_TITLE_WORDS;
  });
}

const LEADING_FILLER = /^(?:(?:before|prior to|after) that|previously|earlier|then|most recently|currently|now|today)[,:]?\s+/i;
const LEAD_IN = /^(?:(?:i|i've|i have)\s+)?(?:am|was|'m|’m|been|have been|worked as|work as|currently|now|still|\s)*\s*(?:an?|the)\s+/i;

/**
 * For a sentence inside a long paragraph ("Product Manager at a payments
 * company for 6 years. Owned the roadmap..."): only the words that open the
 * sentence can be a title, so a title named later in passing ("worked with the
 * Data Analyst") is never read as a job the person held.
 */
function leadingTitleCandidates(sentence: string): string[] {
  const cleaned = sentence
    .replace(/^[\s\-–—•*·>#]+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?;]+$/, "")
    .replace(LEADING_FILLER, "");
  const first = cleaned.split(/\s*(?:[,|•·:;()[\]]|\s[–—-]\s|\s@\s|\bat\b|\bfor\b|\bin\b|\bwith\b)\s*/i)[0]?.trim() ?? "";
  const stripped = first.replace(LEAD_IN, "").trim();
  return [...new Set([first, stripped])].filter((piece) => piece && piece.split(/\s+/).length <= MAX_TITLE_WORDS);
}

/**
 * Every role family whose posted titles match a title written in the text, in
 * the order the text first names them (a résumé lists the newest job first).
 * Exact title matching only (findFamilyByTitle), so prose never matches.
 */
export function findTitlesInText(inputText: string): FamilyTitleMatch[] {
  if (typeof inputText !== "string") return [];
  const found: FamilyTitleMatch[] = [];
  const seen = new Set<string>();
  const pieces: string[][] = [];
  for (const line of inputText.replace(/\r\n?/g, "\n").split("\n").slice(0, 80)) {
    // A short line is read whole (résumé layout). A long line is prose: read each sentence's opening words.
    if (line.trim().length <= MAX_TITLE_LINE_CHARS) pieces.push(titleSegments(line));
    else for (const sentence of line.split(/(?<=[.!?;])\s+/).slice(0, 40)) pieces.push(leadingTitleCandidates(sentence));
  }
  for (const segments of pieces) {
    for (const segment of segments) {
      const match = findFamilyByTitle(segment);
      if (!match || seen.has(match.family.id)) continue;
      seen.add(match.family.id);
      found.push(match);
      break;
    }
  }
  return found;
}

// ---------------------------------------------------------------------------
// Match context
// ---------------------------------------------------------------------------

export type CareerMapMatchContext = {
  /** The family of the title the person holds now (from the model's previousTitle, else the first title in the text). */
  ownTitleFamilyId: string | null;
  /** Families of every title the text names, own title included. */
  titleFamilyIds: ReadonlySet<string>;
  /** Scorer points per family id (offerable families with a positive score). */
  scores: ReadonlyMap<string, number>;
  /** The input itself names AI or machine-learning work. */
  inputMentionsAi: boolean;
};

export function buildMatchContext(inputText: string, previousTitle?: string | null): CareerMapMatchContext {
  const text = typeof inputText === "string" ? inputText : "";
  const titles = findTitlesInText(text);
  const fromPrevious = typeof previousTitle === "string" ? findFamilyByTitle(previousTitle) : null;
  const own = fromPrevious ?? titles[0] ?? null;
  const titleFamilyIds = new Set(titles.map((entry) => entry.family.id));
  if (own) titleFamilyIds.add(own.family.id);
  const scores = new Map(scoreFamilies(text, { limit: CAREER_ROLE_FAMILIES.length }).map((entry) => [entry.family.id, entry.score] as const));
  return { ownTitleFamilyId: own?.family.id ?? null, titleFamilyIds, scores, inputMentionsAi: hasAiWord(text) };
}

// ---------------------------------------------------------------------------
// Gates
// ---------------------------------------------------------------------------

/**
 * Null when `family` may be the primary role for this input, otherwise a plain
 * reason (used in the prompt and in retry problems). The family of a title the
 * person has held always passes: they have done that job.
 */
export function primaryGateReason(family: CareerRoleFamily, context: CareerMapMatchContext): string | null {
  if (context.titleFamilyIds.has(family.id)) return null;
  if (family.reach === "stretch" && family.baseFamilyId) {
    const base = getFamily(family.baseFamilyId);
    const baseTitle = base ? displayHeadline(base) ?? base.headline : family.baseFamilyId;
    const baseMatched = context.titleFamilyIds.has(family.baseFamilyId) || (context.scores.get(family.baseFamilyId) ?? 0) >= BASE_MATCH_MIN_SCORE;
    if (!baseMatched) return `it builds on ${baseTitle} work, which the text does not show`;
    if (family.field === "ai" && !context.inputMentionsAi) return "the text does not mention AI or machine-learning work";
    return null;
  }
  if (family.reach === "advanced") {
    if ((context.scores.get(family.id) ?? 0) >= ADVANCED_PRIMARY_MIN_SCORE) return null;
    return "it is an advanced role and the text does not show that job's own work";
  }
  return null;
}

export type RoleGateResult = {
  /** Role ids in their final order: primary first, then the three alternates. */
  ids: string[];
  /** Index (in the input order) of the alternate promoted to primary, or null when nothing moved. */
  promotedIndex: number | null;
  /** Ids that failed the primary gate and now sit (or stay) among the alternates: label them as a later step. */
  laterStepIds: string[];
  /** Problems the code cannot fix by reordering; the answer must be retried. */
  problems: string[];
};

/**
 * Applies the primary gates to the model's four roles (ids in order, primary
 * first). A primary that fails swaps places with the first alternate that
 * passes; when none passes the answer is rejected. More than one advanced
 * family is rejected too (dropping one would leave two alternates).
 */
export function applyRoleGates(ids: readonly string[], context: CareerMapMatchContext): RoleGateResult {
  const order = [...ids];
  const problems: string[] = [];
  let promotedIndex: number | null = null;
  const reasonFor = (id: string) => {
    const family = getFamily(id);
    return family ? primaryGateReason(family, context) : null;
  };

  const primaryReason = order.length ? reasonFor(order[0]!) : null;
  if (primaryReason) {
    const swapIndex = order.findIndex((id, index) => index > 0 && reasonFor(id) === null);
    if (swapIndex > 0) {
      [order[0], order[swapIndex]] = [order[swapIndex]!, order[0]!];
      promotedIndex = swapIndex;
    } else {
      problems.push(`"${order[0]}" cannot be the primary role: ${primaryReason}. Choose a primary role the text supports directly.`);
    }
  }

  // A job the person has already held is not a reach for them, so it does not use up the one advanced slot.
  const advanced = order.filter((id) => getFamily(id)?.reach === "advanced" && !context.titleFamilyIds.has(id));
  if (advanced.length > 1) {
    problems.push(`At most one advanced role per map (not counting a job the person has held); this answer has ${advanced.map((id) => `"${id}"`).join(", ")}. Replace all but one.`);
  }

  const laterStepIds = order.slice(1).filter((id) => reasonFor(id) !== null);
  return { ids: order, promotedIndex, laterStepIds, problems };
}

/** The own-title family must be among the four roles when it is offerable. Null when satisfied. */
export function sameTitleProblem(ids: readonly string[], context: CareerMapMatchContext): string | null {
  const ownId = context.ownTitleFamilyId;
  if (!ownId) return null;
  const family = getFamily(ownId);
  if (!family || !isOfferable(family) || ids.includes(ownId)) return null;
  const title = displayHeadline(family) ?? family.headline;
  return `The person's own title is still posted as "${title}" ([${ownId}]). That family must be one of the four roles: do not rename a job that has not been renamed.`;
}

// ---------------------------------------------------------------------------
// Candidates
// ---------------------------------------------------------------------------

export type CareerMapCandidateReason = "own-title" | "title-history" | "match" | "related" | "breadth";

export type CareerMapCandidate = {
  family: CareerRoleFamily;
  reason: CareerMapCandidateReason;
  /** Scorer points (0 when it was added for another reason). */
  score: number;
  /** Signals and titles the scorer found in the text. */
  matched: string[];
  /** Null when it may be primary; otherwise why not (shown to the model). */
  primaryGate: string | null;
};

/**
 * Candidate families for the prompt, best first: own title, other titles in
 * the history, the scorer's top families, then related families and one open
 * family per field until there are at least CAREER_MAP_CANDIDATE_MIN.
 * Only offerable families are returned.
 */
export function selectCareerMapCandidates(inputText: string, context: CareerMapMatchContext = buildMatchContext(inputText)): CareerMapCandidate[] {
  const out: CareerMapCandidate[] = [];
  const seen = new Set<string>();
  const scored = scoreFamilies(inputText, { limit: CAREER_ROLE_FAMILIES.length });
  const matchedBy = new Map(scored.map((entry) => [entry.family.id, entry] as const));
  const add = (family: CareerRoleFamily | null | undefined, reason: CareerMapCandidateReason) => {
    if (!family || seen.has(family.id) || !isOfferable(family) || out.length >= CAREER_MAP_CANDIDATE_LIMIT) return;
    seen.add(family.id);
    const hit = matchedBy.get(family.id);
    out.push({ family, reason, score: hit?.score ?? 0, matched: hit?.matched ?? [], primaryGate: primaryGateReason(family, context) });
  };

  if (context.ownTitleFamilyId) add(getFamily(context.ownTitleFamilyId), "own-title");
  for (const match of findTitlesInText(inputText).slice(0, MAX_HISTORY_TITLES)) add(match.family, "title-history");
  // Strong matches first. A single shared word (an accounts payable clerk whose
  // employer is a "distributor" scoring for a sales family) is a weak match: it
  // waits until the families related to the strong ones have had their turn.
  const top = scored.slice(0, SCORED_CANDIDATES);
  for (const entry of top) if (entry.score >= BASE_MATCH_MIN_SCORE) add(entry.family, "match");

  if (out.length < CAREER_MAP_CANDIDATE_MIN) {
    for (const anchor of [...out]) {
      // Engineering has no open-reach families. A developer can still explore
      // related systems, testing and data work. Keep the usual primary gates.
      if (anchor.family.careerPathId === "software-engineering") {
        for (const id of ["devops-engineer", "qa-analyst", "data-engineer", "systems-administrator",
          "it-support-specialist", "data-analyst", "solutions-engineer"]) {
          if (out.length >= CAREER_MAP_CANDIDATE_MIN) break;
          add(getFamily(id), "related");
        }
      }
      for (const related of relatedFamilies(anchor.family)) {
        if (out.length >= CAREER_MAP_CANDIDATE_MIN) break;
        if (related.reach === "open") add(related, "related");
      }
    }
  }
  for (const entry of top) {
    if (out.length >= CAREER_MAP_CANDIDATE_MIN) break;
    add(entry.family, "breadth");
  }
  if (out.length < CAREER_MAP_CANDIDATE_MIN) {
    for (const { id } of CAREER_FIELDS) {
      if (out.length >= CAREER_MAP_CANDIDATE_MIN) break;
      add(
        CAREER_ROLE_FAMILIES.find((family) => family.field === id && family.reach === "open" && isOfferable(family)),
        "breadth",
      );
    }
  }
  return out;
}

const KIND_NOTES: Record<CareerRoleFamily["kind"], string> = {
  new: "new (a title that barely existed five years ago)",
  reshaped: "reshaped (a long-standing title whose tasks have changed)",
  growth: "growth (a long-standing title with measured hiring growth)",
};

const REASON_NOTES: Record<CareerMapCandidateReason, string> = {
  "own-title": "THE PERSON'S OWN TITLE (same title): must be one of the four roles",
  "title-history": "a title the person has held",
  match: "matched the text",
  related: "related to the best match",
  breadth: "added for breadth",
};

/** The candidate block of the prompt: everything the model may know about each family. */
/**
 * Tools the family's postings ask for that the text does not name (matched as
 * whole words, case ignored). For a title the person already holds these are
 * the honest gaps; the catalog's typical gaps describe a newcomer.
 */
export function unmentionedExpectedTools(family: CareerRoleFamily, text: string, limit = 6): string[] {
  const haystack = ` ${(typeof text === "string" ? text : "").toLowerCase().replace(/[^a-z0-9+#.]+/g, " ").replace(/\.(?=\s|$)/g, " ")} `;
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of family.taskVocabulary) {
    for (const tool of entry.expectedTools) {
      const key = tool.toLowerCase();
      if (!tool.trim() || seen.has(key)) continue;
      seen.add(key);
      // "UKG (Kronos)" counts as named when either name appears.
      const names = key.split(/[()]/).map((part) => part.replace(/[^a-z0-9+#.]+/g, " ").trim()).filter(Boolean);
      if (names.some((name) => haystack.includes(` ${name} `))) continue;
      result.push(tool);
    }
  }
  return result.slice(0, limit);
}

export function buildCandidateFamiliesPromptBlock(candidates: readonly CareerMapCandidate[], inputText = ""): string {
  const blocks = candidates.map((candidate, index) => {
    const family = candidate.family;
    // A title the person holds or has held: the newcomer gaps do not apply.
    const held = candidate.reason === "own-title" || candidate.reason === "title-history";
    const heldTools = held ? unmentionedExpectedTools(family, inputText) : [];
    const headline = displayHeadline(family) ?? family.headline;
    const posted = postedTitles(family, { min: POSTED_AS_MIN_POSTINGS })
      .map((entry) => entry.title)
      .filter((title) => title !== headline);
    const base = family.baseFamilyId ? getFamily(family.baseFamilyId) : null;
    const lines = [
      `${index + 1}. [${family.id}] ${headline} — ${REASON_NOTES[candidate.reason]}${candidate.matched.length ? `; matched: ${candidate.matched.slice(0, 5).join(", ")}` : ""}`,
      `   postedTitle options: ${[headline, ...posted].map((title) => `"${title}"`).join(", ")}`,
      `   kind: ${KIND_NOTES[family.kind]}; reach: ${family.reach}${base ? `; base job: [${base.id}] ${displayHeadline(base) ?? base.headline}` : ""}`,
      candidate.primaryGate ? `   may be primary: no (${candidate.primaryGate}); alternate only, as a later step` : "",
      family.barrier ? `   barrier: ${family.barrier}` : "",
      family.blurb ? `   what the job is: ${family.blurb}` : "",
      family.coreCapabilities.length ? `   core capabilities: ${family.coreCapabilities.join(" | ")}` : "",
      held
        ? `   the person has held this title, so the basics of the job are not gaps. Gaps for it come only from what postings now ask for that the text does not name${heldTools.length ? `: ${heldTools.map((tool) => `"${tool}"`).join(", ")}` : ""}, or from proof a stranger can open.`
        : family.typicalGaps.length
          ? `   typical gaps: ${family.typicalGaps.join(" | ")}`
          : "",
      family.taskVocabulary.length
        ? [
            "   task vocabulary (old résumé wording -> postedAs now [expectedTools]):",
            ...family.taskVocabulary.map((entry) => `     - ${entry.then} -> "${entry.postedAs}" [${entry.expectedTools.map((tool) => `"${tool}"`).join(", ")}]`),
          ].join("\n")
        : "",
    ];
    return lines.filter(Boolean).join("\n");
  });
  return ["CANDIDATE ROLE FAMILIES (pre-selected for this text, best first; the only valid titleId values are the [ids] below):", ...blocks].join("\n");
}
