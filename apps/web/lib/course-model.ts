import {
  CAREER_PATHS,
  COURSE_LEVELS,
  FOUNDATION_MODULES,
  SHARED_BUILD_MODULES,
  canonicalModuleTitle,
  getCareerPath,
  getCurriculumModuleById,
  getCurriculumTrack,
  type CourseLevelId,
  type CurriculumModuleContent,
} from "@aitutor/shared";
import { MODEL_LAB_MODULES, modelLabModuleDone, type ModelLabProgressInput } from "@/lib/model-lab/modules";

/**
 * The course (rebuild 2026-12-08): four levels for one track.
 *   1 Foundations (shared)            tutor-run modules
 *   2 Your field, with AI (track)     tutor-run modules
 *   3 Build and automate              track capstone + two shared modules
 *   4 Proof and Model Lab             Proof Studio pieces + the five Model Lab modules
 *
 * Progress is read from what the learner has actually done (completed tutor
 * sessions, proof pieces, lab runs), so nothing extra is stored. Pure: the
 * loader in lib/course.ts gathers the inputs.
 */

export const COURSE_PROJECT_SLUG_PREFIX = "course-";

export type CourseModuleKind = "tutor" | "proof" | "lab";
export type CourseModuleStatus = "done" | "started" | "not_started";

export type CourseModuleView = {
  id: string;
  title: string;
  summary: string;
  minutes: number | null;
  kind: CourseModuleKind;
  status: CourseModuleStatus;
  /** Lesson page for tutor-run modules; the tool page for proof and lab modules. */
  href: string;
};

export type CourseLevelView = {
  id: CourseLevelId;
  number: number;
  title: string;
  summary: string;
  modules: CourseModuleView[];
  doneCount: number;
};

export type CourseView = {
  careerPathId: string;
  careerPathName: string;
  levels: CourseLevelView[];
  doneCount: number;
  totalCount: number;
  /** The level the learner is working in: the first with an unfinished module (4 when all are done). */
  currentLevel: number;
  /** First unfinished module in course order, or null when the course is complete. */
  nextModule: CourseModuleView | null;
};

export type CourseProgressInput = {
  /** Module titles of completed tutor sessions (legacy titles are fine). */
  completedTutorTitles: string[];
  /** Curriculum module ids that have a course project (started). */
  startedModuleIds: string[];
  proof: { site: boolean; model: boolean; log: boolean };
  lab: ModelLabProgressInput | null;
};

export const PROOF_MODULES: Array<{ id: string; key: "site" | "model" | "log"; title: string; summary: string; href: string }> = [
  {
    id: "proof-site",
    key: "site",
    title: "Publish your proof site",
    summary: "A public page with your new title, what you did before and how it translates, linked to the work you built in this course.",
    href: "/dashboard/proof/site",
  },
  {
    id: "proof-voice-model",
    key: "model",
    title: "Build your voice model",
    summary: "Add samples of your own writing and publish a voice model visitors can compare with the untuned model. It works in context: nothing is trained yet.",
    href: "/dashboard/proof/model",
  },
  {
    id: "proof-build-log",
    key: "log",
    title: "Write your build log",
    summary: "Short public posts about what you built in Levels 2 and 3, what broke and what you changed.",
    href: "/dashboard/proof/log",
  },
];

export function courseProjectSlug(moduleId: string) {
  return `${COURSE_PROJECT_SLUG_PREFIX}${moduleId}`;
}

/** The curriculum module a course project was started for, or null. Tolerates a "-2" style uniqueness suffix. */
export function courseModuleIdFromProjectSlug(slug: string | null | undefined): string | null {
  const value = String(slug ?? "");
  if (!value.startsWith(COURSE_PROJECT_SLUG_PREFIX)) return null;
  const id = value.slice(COURSE_PROJECT_SLUG_PREFIX.length);
  if (getCurriculumModuleById(id)) return id;
  const unsuffixed = id.replace(/-\d+$/, "");
  return getCurriculumModuleById(unsuffixed) ? unsuffixed : null;
}

/** The track the course follows: the explicit choice, else the learner's path, else the first path. */
export function resolveCourseTrackId(...candidates: Array<string | null | undefined>): string {
  for (const candidate of candidates) {
    if (candidate && getCurriculumTrack(candidate)) return candidate;
  }
  return CAREER_PATHS[0].id;
}

function tutorModuleView(module: CurriculumModuleContent, input: CourseProgressInput, completed: Set<string>): CourseModuleView {
  const status: CourseModuleStatus = completed.has(module.title)
    ? "done"
    : input.startedModuleIds.includes(module.id)
      ? "started"
      : "not_started";
  return {
    id: module.id,
    title: module.title,
    summary: module.summary,
    minutes: module.minutes,
    kind: "tutor",
    status,
    href: `/dashboard/course/${module.id}`,
  };
}

export function buildCourseView(careerPathId: string, input: CourseProgressInput): CourseView {
  const trackId = resolveCourseTrackId(careerPathId);
  const track = getCurriculumTrack(trackId)!;
  const completed = new Set(input.completedTutorTitles.map((title) => canonicalModuleTitle(title, trackId)));

  const modulesByLevel: Record<CourseLevelId, CourseModuleView[]> = {
    foundations: FOUNDATION_MODULES.map((module) => tutorModuleView(module, input, completed)),
    field: track.workflow.map((module) => tutorModuleView(module, input, completed)),
    build: [track.capstone, ...SHARED_BUILD_MODULES].map((module) => tutorModuleView(module, input, completed)),
    proof: [
      ...PROOF_MODULES.map((piece) => ({
        id: piece.id,
        title: piece.title,
        summary: piece.summary,
        minutes: null,
        kind: "proof" as const,
        status: (input.proof[piece.key] ? "done" : "not_started") as CourseModuleStatus,
        href: piece.href,
      })),
      ...MODEL_LAB_MODULES.map((module) => ({
        id: `lab-${module.id}`,
        title: `Model Lab ${module.number}: ${module.title}`,
        summary: module.doIt,
        minutes: null,
        kind: "lab" as const,
        status: (input.lab && modelLabModuleDone(module.id, input.lab) ? "done" : "not_started") as CourseModuleStatus,
        href: "/dashboard/proof/lab",
      })),
    ],
  };

  const levels: CourseLevelView[] = COURSE_LEVELS.map((level) => {
    const modules = modulesByLevel[level.id];
    return {
      id: level.id,
      number: level.number,
      title: level.title,
      summary: level.summary,
      modules,
      doneCount: modules.filter((module) => module.status === "done").length,
    };
  });

  const all = levels.flatMap((level) => level.modules);
  const nextModule = all.find((module) => module.status !== "done") ?? null;
  const currentLevel = levels.find((level) => level.doneCount < level.modules.length)?.number ?? levels.length;

  return {
    careerPathId: trackId,
    careerPathName: getCareerPath(trackId)?.name ?? trackId,
    levels,
    doneCount: all.filter((module) => module.status === "done").length,
    totalCount: all.length,
    currentLevel,
    nextModule,
  };
}

export type CourseSidebarLevel = {
  level: number;
  label: string;
  subtitle: string;
  progressPct: number;
  progressText: string;
};

/** Sidebar card: the course level replaces the old XP level as the learner's level. */
export function courseSidebarLevel(course: CourseView): CourseSidebarLevel {
  const level = course.levels[course.currentLevel - 1];
  const complete = course.doneCount === course.totalCount;
  const pct = level.modules.length ? Math.round((level.doneCount / level.modules.length) * 100) : 0;
  return {
    level: level.number,
    label: `Level ${level.number}`,
    subtitle: level.title,
    progressPct: complete ? 100 : Math.max(4, pct),
    progressText: complete
      ? "Course complete"
      : `${level.doneCount} of ${level.modules.length} modules done in this level`,
  };
}
