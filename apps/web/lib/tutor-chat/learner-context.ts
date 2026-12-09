import { getCareerMapTitle, getCurriculumModuleById, type BuildLogPost, type CareerMap, type Project } from "@aitutor/shared";
import { PROOF_MODULES, type CourseModuleStatus, type CourseView } from "@/lib/course-model";
import { MODEL_LAB_MODULES } from "@/lib/model-lab/modules";
import type { ModelLabRun } from "@/lib/model-lab/types";

/**
 * Learner context for the tutor chat (2026-12-09).
 *
 * The chat route gathers what the app already stores about the signed-in
 * learner (career map, course progress, build log, projects, Model Lab runs)
 * and this module turns it into one short block of plain lines for the
 * prompt. Pure: no I/O, so it is unit tested; the loader is
 * lib/tutor-chat/load-context.ts.
 *
 * Rules:
 * - Only the learner's own records reach this module (the loader reads by
 *   their profile id). Nothing here looks anyone up.
 * - Compact: every line is cut, lists are capped, and the whole block is
 *   capped at LEARNER_CONTEXT_MAX_CHARS (a few hundred tokens).
 * - No ids, emails, tokens, checkpoint paths or raw résumé text.
 */

export const LEARNER_CONTEXT_MAX_CHARS = 1800;
const LINE_MAX = 220;

export type TutorMapContext = {
  newTitle: string;
  previousTitle: string | null;
  fitLabel: string | null;
  /** Destination skills from the map's translations ("Building AI launch workflows"). */
  topSkills: string[];
  /** Gaps the map says to close. */
  gaps: string[];
  /** The alternate titles (up to 3). */
  alternates: string[];
};

export type TutorCourseContext = {
  trackName: string;
  currentLevelLabel: string | null;
  doneCount: number;
  totalCount: number;
  nextModuleTitle: string | null;
  /** Modules the learner has started but not finished, in course order. */
  inProgressTitles: string[];
};

export type TutorFocusModule = {
  id: string;
  kind: "tutor" | "lab" | "proof";
  title: string;
  summary: string;
  expectedOutput: string | null;
  /** Short step titles (the first sentence of each playbook step). */
  steps: string[];
  proofChecklist: string[];
  skills: string[];
  status: CourseModuleStatus | null;
};

export type TutorBuildLogItem = { title: string; status: "draft" | "published"; date: string | null };
export type TutorProjectItem = { title: string; state: Project["state"] };
export type TutorModelLabItem = { baseModel: string; status: ModelLabRun["status"]; date: string | null };

export type LearnerContextInput = {
  learner: { name: string | null; roleLabel: string | null };
  map: TutorMapContext | null;
  course: TutorCourseContext | null;
  /** The project this chat belongs to. */
  project: TutorProjectItem | null;
  buildLog: TutorBuildLogItem[];
  projects: TutorProjectItem[];
  modelLab: TutorModelLabItem[];
};

/** Collapses whitespace and cuts a value to `max` characters with an ellipsis. */
export function clipText(value: string | null | undefined, max = LINE_MAX): string {
  const text = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 3)).trimEnd()}...`;
}

function dateOnly(value: string | null | undefined): string | null {
  const text = String(value ?? "");
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : null;
}

function list(values: string[], max: number, itemMax = 90): string {
  return values
    .map((value) => clipText(String(value ?? "").trim().replace(/[.;]+$/, ""), itemMax))
    .filter(Boolean)
    .slice(0, max)
    .join("; ");
}

// --- mappers from stored records ----------------------------------------------------

export function summarizeCareerMapForTutor(map: CareerMap | null | undefined): TutorMapContext | null {
  if (!map) return null;
  const title = getCareerMapTitle(map.primary.titleId);
  if (!title) return null;
  const fitLabels: Record<string, string> = { strong: "strong match", good: "good match", stretch: "stretch match" };
  return {
    newTitle: title.title,
    previousTitle: map.person.previousTitle || null,
    fitLabel: fitLabels[map.primary.fit] ?? null,
    topSkills: map.translations.map((entry) => entry.now).slice(0, 4),
    gaps: map.gaps.map((entry) => entry.gap).slice(0, 3),
    alternates: map.alternates
      .map((entry) => getCareerMapTitle(entry.titleId)?.title ?? "")
      .filter(Boolean)
      .slice(0, 3),
  };
}

export function summarizeCourseForTutor(course: CourseView | null | undefined): TutorCourseContext | null {
  if (!course) return null;
  const level = course.levels[course.currentLevel - 1] ?? null;
  const inProgress = course.levels.flatMap((entry) => entry.modules).filter((module) => module.status === "started");
  return {
    trackName: course.careerPathName,
    currentLevelLabel: level ? `Level ${level.number}, ${level.title} (${level.doneCount} of ${level.modules.length} done)` : null,
    doneCount: course.doneCount,
    totalCount: course.totalCount,
    nextModuleTitle: course.nextModule?.title ?? null,
    inProgressTitles: inProgress.map((module) => module.title).slice(0, 3),
  };
}

export function summarizeBuildLogForTutor(posts: Array<Pick<BuildLogPost, "title" | "status" | "publishedAt" | "updatedAt">>): TutorBuildLogItem[] {
  return posts
    .slice()
    .sort((a, b) => String(b.publishedAt ?? b.updatedAt).localeCompare(String(a.publishedAt ?? a.updatedAt)))
    .slice(0, 3)
    .map((post) => ({
      title: post.title,
      status: post.status === "published" ? "published" : "draft",
      date: dateOnly(post.publishedAt ?? post.updatedAt),
    }));
}

export function summarizeProjectsForTutor(projects: Array<Pick<Project, "title" | "state" | "updatedAt">>): TutorProjectItem[] {
  return projects
    .filter((project) => project.state !== "archived")
    .slice()
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
    .slice(0, 3)
    .map((project) => ({ title: project.title, state: project.state }));
}

/** Base model and status only: never the checkpoint path, samples or errors. */
export function summarizeModelLabForTutor(runs: Array<Pick<ModelLabRun, "baseModel" | "status" | "createdAt" | "finishedAt">>): TutorModelLabItem[] {
  return runs
    .slice()
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 2)
    .map((run) => ({ baseModel: run.baseModel, status: run.status, date: dateOnly(run.finishedAt ?? run.createdAt) }));
}

/** The first sentence of a playbook step: its title and minutes, without the long prompt that follows. */
export function playbookStepTitle(step: string): string {
  const text = clipText(step, 400);
  const end = text.search(/\.\s/);
  return clipText(end > 0 ? text.slice(0, end) : text, 110);
}

/**
 * Resolves a module id from the course (a tutor-run curriculum module, a
 * Model Lab lesson "lab-<id>" or a Proof Studio piece) into what the tutor
 * needs to stay on that lesson. Unknown ids return null.
 */
export function resolveTutorFocusModule(moduleId: string | null | undefined, status: CourseModuleStatus | null = null): TutorFocusModule | null {
  const id = String(moduleId ?? "").trim();
  if (!id) return null;

  const ref = getCurriculumModuleById(id);
  if (ref) {
    const module = ref.module;
    return {
      id: module.id,
      kind: "tutor",
      title: module.title,
      summary: module.summary,
      expectedOutput: module.playbook.expectedOutput,
      steps: module.playbook.steps.map(playbookStepTitle).slice(0, 6),
      proofChecklist: module.playbook.proofChecklist.slice(0, 3),
      skills: module.skills.slice(0, 4),
      status,
    };
  }

  if (id.startsWith("lab-")) {
    const lab = MODEL_LAB_MODULES.find((entry) => `lab-${entry.id}` === id);
    if (!lab) return null;
    return {
      id,
      kind: "lab",
      title: `Model Lab ${lab.number}: ${lab.title}`,
      summary: clipText(lab.idea[0] ?? "", 260),
      expectedOutput: lab.doIt,
      steps: [],
      proofChecklist: [],
      skills: lab.terms.map((term) => term.term).slice(0, 4),
      status,
    };
  }

  const proof = PROOF_MODULES.find((entry) => entry.id === id);
  if (proof) {
    return {
      id,
      kind: "proof",
      title: proof.title,
      summary: proof.summary,
      expectedOutput: null,
      steps: [],
      proofChecklist: [],
      skills: [],
      status,
    };
  }
  return null;
}

// --- the blocks ---------------------------------------------------------------------

const STATUS_WORDS: Record<CourseModuleStatus, string> = {
  done: "done",
  started: "started",
  not_started: "not started yet",
};

/** One short block of facts about the learner. Empty sections are left out, never guessed. */
export function buildLearnerContextBlock(input: LearnerContextInput): string {
  const lines: string[] = [];
  const name = clipText(input.learner.name, 60);
  const role = clipText(input.learner.roleLabel, 80);
  if (name || role) lines.push(`Learner: ${[name, role ? `currently ${role}` : ""].filter(Boolean).join(", ")}`);

  if (input.map) {
    const map = input.map;
    const from = map.previousTitle ? ` (from ${clipText(map.previousTitle, 60)})` : "";
    const fit = map.fitLabel ? `, ${map.fitLabel}` : "";
    lines.push(`Career map target title: ${clipText(map.newTitle, 80)}${from}${fit}`);
    if (map.topSkills.length) lines.push(`Skills their past work already maps to: ${list(map.topSkills, 4)}`);
    if (map.gaps.length) lines.push(`Gaps to close: ${list(map.gaps, 3, 120)}`);
    if (map.alternates.length) lines.push(`Alternate titles: ${list(map.alternates, 3)}`);
  } else {
    lines.push("Career map: none linked yet");
  }

  if (input.course) {
    const course = input.course;
    lines.push(
      `Course: ${clipText(course.trackName, 60)} track, ${course.doneCount} of ${course.totalCount} modules done` +
        (course.currentLevelLabel ? `; working in ${clipText(course.currentLevelLabel, 90)}` : ""),
    );
    if (course.inProgressTitles.length) lines.push(`Modules started: ${list(course.inProgressTitles, 3, 60)}`);
    if (course.nextModuleTitle) lines.push(`Next module in their plan: ${clipText(course.nextModuleTitle, 80)}`);
  }

  if (input.project) {
    lines.push(`This chat's project: ${clipText(input.project.title, 80)} (${input.project.state})`);
  }

  const otherProjects = input.projects.filter((project) => !input.project || project.title !== input.project.title);
  if (otherProjects.length) {
    lines.push(`Other recent projects: ${otherProjects.map((project) => `${clipText(project.title, 60)} (${project.state})`).slice(0, 3).join("; ")}`);
  }

  if (input.buildLog.length) {
    lines.push(
      `Build log posts: ${input.buildLog
        .map((post) => `"${clipText(post.title, 70)}" (${post.status}${post.date ? ` ${post.date}` : ""})`)
        .join("; ")}`,
    );
  } else {
    lines.push("Build log posts: none yet");
  }

  if (input.modelLab.length) {
    lines.push(
      `Model Lab runs: ${input.modelLab
        .map((run) => `${clipText(run.baseModel, 60)}, ${run.status}${run.date ? ` ${run.date}` : ""}`)
        .join("; ")}`,
    );
  }

  return capBlock(lines.map((line) => clipText(line, LINE_MAX)));
}

/** Keeps whole lines, in order, until the block reaches the cap. */
function capBlock(lines: string[], max = LEARNER_CONTEXT_MAX_CHARS): string {
  const kept: string[] = [];
  let length = 0;
  for (const line of lines) {
    if (!line) continue;
    const next = length + line.length + (kept.length ? 1 : 0);
    if (next > max) break;
    kept.push(line);
    length = next;
  }
  return kept.join("\n");
}

/** The lesson the chat was opened from, so the tutor stays on it. */
export function buildFocusModuleBlock(module: TutorFocusModule | null): string {
  if (!module) return "";
  const lines = [
    `Lesson: ${clipText(module.title, 90)}${module.status ? ` (${STATUS_WORDS[module.status]})` : ""}`,
    `What it teaches: ${clipText(module.summary, 200)}`,
  ];
  if (module.expectedOutput) lines.push(`They end with: ${clipText(module.expectedOutput, 200)}`);
  if (module.steps.length) {
    lines.push("Steps:");
    module.steps.forEach((step, index) => lines.push(`${index + 1}. ${clipText(step, 110)}`));
  }
  if (module.proofChecklist.length) lines.push(`Proof to capture: ${list(module.proofChecklist, 3, 110)}`);
  if (module.skills.length) lines.push(`Skills: ${list(module.skills, 4, 60)}`);
  return capBlock(lines, 1400);
}
