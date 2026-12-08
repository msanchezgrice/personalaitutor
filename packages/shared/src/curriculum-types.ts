/**
 * Curriculum content types (course rebuild, 2026-12-08).
 *
 * The course has four levels. Level 1 (Foundations) and two Level 3 modules
 * are shared by every track; Level 2 (workflow modules) and the Level 3
 * capstone are written per track (career path). Level 4 is Proof Studio and
 * the Model Lab, which live in apps/web.
 *
 * Every tutor-run module has two parts:
 * - a lesson: the idea in plain words, the terms it introduces, one worked
 *   example and the mistakes to avoid. Read before starting.
 * - a playbook: the steps the learner runs inside an AI tool, each with a
 *   copy-pasteable prompt, producing pasteable evidence and one final
 *   artifact. About 45 minutes.
 */

/** Keys of the external tools a playbook can offer (see TOOL_LAUNCHES in module-playbooks.ts). */
export const CURRICULUM_TOOL_KEYS = [
  "chatgpt",
  "claude",
  "notion",
  "google-analytics",
  "hubspot",
  "zendesk",
  "zapier",
  "make",
  "greenhouse",
  "midjourney",
  "figma",
  "github",
  "cursor",
] as const;

export type CurriculumToolKey = (typeof CURRICULUM_TOOL_KEYS)[number];

export type CurriculumLesson = {
  /** 2-4 short paragraphs that teach the idea in plain words. */
  idea: string[];
  /** 2-5 terms the module introduces, each with a one-sentence meaning. */
  terms: Array<{ term: string; meaning: string }>;
  /** One worked example in 2-4 sentences. Any person or company in it is fictional and the text starts with "Example:". */
  example: string;
  /** 2-3 common mistakes, each one sentence that says what goes wrong and what to do instead. */
  mistakes: string[];
};

export type CurriculumPlaybook = {
  /** One or two sentences: why this module matters for the work. */
  why: string;
  /** One sentence: the final artifact the learner ends with. */
  expectedOutput: string;
  /** Exactly 3 items, each "Paste ..." or "Attach ...": the evidence that proves the work happened. */
  proofChecklist: string[];
  /**
   * 4-6 steps. Each step is one string that starts with a short imperative
   * title and its minutes in brackets, e.g. 'Map the queue (8 min). Paste
   * this prompt: "..." Paste the output into your evidence notes.'
   * Prompts sit inside double quotes with [square-bracket slots] for what
   * the learner fills in. The last step always asks the tutor to generate
   * the final artifact from the pasted evidence, then attach it.
   */
  steps: string[];
  /** 2-4 tool keys, chatgpt or claude first. */
  tools: CurriculumToolKey[];
};

export type CurriculumModuleContent = {
  /** Stable kebab-case id, unique across the whole course. Never change it once shipped. */
  id: string;
  /** Short title in title case, 2-6 words. Unique across the course. */
  title: string;
  /** One sentence on what the learner can do after the module. */
  summary: string;
  /** Typical minutes for the playbook (35-60). */
  minutes: number;
  /** 2-4 skills the module builds, as short gerund phrases ("Writing eval test cases"). */
  skills: string[];
  /** Earlier titles this module replaces, so old plans, sessions and catalog rows still resolve. */
  legacyTitles?: string[];
  lesson: CurriculumLesson;
  playbook: CurriculumPlaybook;
};

export type CurriculumTrackContent = {
  /** CAREER_PATHS id. */
  careerPathId: string;
  /** One phrase for what the track builds toward (shown under the track name). */
  coreSkillDomain: string;
  /** 3-5 current tools the track uses, by product name. */
  tools: string[];
  /** Level 2: three or four workflow modules, in teaching order. */
  workflow: CurriculumModuleContent[];
  /** Level 3: the track's capstone build, which chains the workflow modules into one working system. */
  capstone: CurriculumModuleContent;
};
