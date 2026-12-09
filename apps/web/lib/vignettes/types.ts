/**
 * Interactive workplace AI vignettes (2026-12-09).
 *
 * A vignette is a short, realistic work situation from an everyday US industry:
 * a brief, an inspectable artifact (a table, log or memo) and an AI draft with
 * planted flaws. The learner finds the flaws, writes the corrected prompt or
 * rule, decides where a human must stay in the loop and explains it in plain
 * business language. The response is scored on four 0-25 dimensions.
 *
 * Plain data only (no server imports) so the catalog, evaluator and UI can all
 * share these types.
 */

export const VIGNETTE_DIFFICULTIES = ["Foundation", "Applied", "Lead"] as const;
export type VignetteDifficulty = (typeof VIGNETTE_DIFFICULTIES)[number];

export const VIGNETTE_DIMENSIONS = ["flawDetection", "promptPrecision", "humanInLoop", "businessClarity"] as const;
export type VignetteDimension = (typeof VIGNETTE_DIMENSIONS)[number];

export const VIGNETTE_DIMENSION_LABELS: Record<VignetteDimension, string> = {
  flawDetection: "Flaw Detection",
  promptPrecision: "Prompt & Rule Precision",
  humanInLoop: "Human-in-the-Loop Judgment",
  businessClarity: "Business Clarity",
};

export const VIGNETTE_DIMENSION_MAX = 25;

/**
 * One thing the grader looks for. `any` is a list of synonym groups: the signal
 * is met when at least `min` groups (default: all of them, capped at 2) have one
 * of their phrases in the response. Phrases are matched case-insensitively on
 * word boundaries, so keep them short and specific.
 */
export type VignetteSignal = {
  id: string;
  /** What a strong answer does, written as a reviewer note. */
  label: string;
  any: string[][];
  min?: number;
};

/** A planted flaw in the AI draft. Detection uses the same synonym-group matching. */
export type VignetteFlaw = VignetteSignal & {
  /** Where in the artifact the evidence sits (shown after evaluation). */
  evidence: string;
  /** Why it matters, shown after evaluation. */
  why: string;
};

export type VignetteTable = {
  caption: string;
  columns: string[];
  rows: string[][];
  /** Optional footnote under the table (source, timestamp, units). */
  note?: string;
};

export type VignetteArtifact = {
  /** e.g. "Staffing grid · 4 West Med-Surg · Sat night" */
  title: string;
  /** Short context line shown above the artifact. */
  context: string;
  tables: VignetteTable[];
  /** Extra source excerpts (policy text, emails, sensor log lines). */
  excerpts: Array<{ label: string; lines: string[] }>;
  /** The AI tool's draft output the learner must inspect. */
  aiDraft: { label: string; lines: string[] };
};

export type VignetteReference = {
  flaws: string[];
  promptOrRule: string;
  humanInLoop: string[];
  businessSummary: string;
};

export type Vignette = {
  slug: string;
  title: string;
  industry: string;
  /** Job the learner plays. */
  role: string;
  difficulty: VignetteDifficulty;
  minutes: number;
  /** One-line hook for the library card. */
  summary: string;
  brief: {
    situation: string;
    stakes: string;
    deliverables: string[];
  };
  artifact: VignetteArtifact;
  /** Hints, hidden by default. They point at where to look, never at the answer. */
  clues: string[];
  /** Placeholder scaffold for the response editor. */
  scaffold: string;
  flaws: VignetteFlaw[];
  promptSignals: VignetteSignal[];
  humanSignals: VignetteSignal[];
  businessSignals: VignetteSignal[];
  reference: VignetteReference;
  /** Transferable skills this practices (shown as chips). */
  skills: string[];
};

export type VignetteEvidenceItem = {
  dimension: VignetteDimension;
  label: string;
  /** Sentence from the learner's response that met the signal, when there is one. */
  quote?: string;
};

export type VignetteEvaluation = {
  slug: string;
  source: "ai" | "heuristic";
  scores: Record<VignetteDimension, number>;
  total: number;
  /** Ids of planted flaws the response caught. */
  flawsCaught: string[];
  strengths: VignetteEvidenceItem[];
  misses: VignetteEvidenceItem[];
  summary: string;
  /** Set when the grader capped scores (too short, pasted reference, etc.). */
  notes: string[];
};
