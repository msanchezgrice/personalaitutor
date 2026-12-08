import type { CurriculumModuleContent, CurriculumTrackContent } from "../curriculum-types";
import { FOUNDATION_MODULES, SHARED_BUILD_MODULES } from "./foundations";
import { TRACKS_A } from "./tracks-a";
import { TRACKS_B } from "./tracks-b";
import { TRACKS_C } from "./tracks-c";

export { FOUNDATION_MODULES, SHARED_BUILD_MODULES };

/** Every track's Level 2 workflow modules and Level 3 capstone, keyed by career path id. */
export const CURRICULUM_TRACKS: CurriculumTrackContent[] = [...TRACKS_A, ...TRACKS_B, ...TRACKS_C];

export type CourseLevelId = "foundations" | "field" | "build" | "proof";

export type CourseLevelDefinition = {
  id: CourseLevelId;
  number: 1 | 2 | 3 | 4;
  title: string;
  summary: string;
};

export const COURSE_LEVELS: CourseLevelDefinition[] = [
  {
    id: "foundations",
    number: 1,
    title: "Foundations",
    summary: "How models work, how to brief them, how to check their output and how to use them safely at work.",
  },
  {
    id: "field",
    number: 2,
    title: "Your field, with AI",
    summary: "The AI workflows your target role runs every week, each practiced on your own work.",
  },
  {
    id: "build",
    number: 3,
    title: "Build and automate",
    summary: "Chain your workflows into one working system, test it and write the run book a team can use.",
  },
  {
    id: "proof",
    number: 4,
    title: "Proof and Model Lab",
    summary: "Publish your proof, then train a small model on your own writing and compare it with in-context prompting.",
  },
];

export type CurriculumModuleRef = {
  module: CurriculumModuleContent;
  level: CourseLevelId;
  /** Career path id for track modules; null for shared Foundations and Build modules. */
  careerPathId: string | null;
  kind: "foundation" | "workflow" | "capstone" | "shared-build";
};

function titleKey(value: string | null | undefined) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const MODULE_REFS: CurriculumModuleRef[] = [
  ...FOUNDATION_MODULES.map((module) => ({
    module,
    level: "foundations" as const,
    careerPathId: null,
    kind: "foundation" as const,
  })),
  ...CURRICULUM_TRACKS.flatMap((track) => [
    ...track.workflow.map((module) => ({
      module,
      level: "field" as const,
      careerPathId: track.careerPathId,
      kind: "workflow" as const,
    })),
    {
      module: track.capstone,
      level: "build" as const,
      careerPathId: track.careerPathId,
      kind: "capstone" as const,
    },
  ]),
  ...SHARED_BUILD_MODULES.map((module) => ({
    module,
    level: "build" as const,
    careerPathId: null,
    kind: "shared-build" as const,
  })),
];

const BY_ID = new Map(MODULE_REFS.map((ref) => [ref.module.id, ref]));

export function listCurriculumModules(): CurriculumModuleRef[] {
  return MODULE_REFS;
}

export function getCurriculumTrack(careerPathId: string | null | undefined): CurriculumTrackContent | null {
  return CURRICULUM_TRACKS.find((track) => track.careerPathId === careerPathId) ?? null;
}

export function getCurriculumModuleById(id: string | null | undefined): CurriculumModuleRef | null {
  return BY_ID.get(String(id ?? "")) ?? null;
}

/** Level 2 titles then the capstone, the order a track is taught in. */
export function trackModuleTitles(careerPathId: string): string[] {
  const track = getCurriculumTrack(careerPathId);
  if (!track) return [];
  return [...track.workflow.map((module) => module.title), track.capstone.title];
}

/**
 * Find a module by its current title or a legacy title (pre-2026-12 catalog).
 * Track modules on the given path win over modules elsewhere, so a stored plan
 * title always resolves inside the learner's own track first.
 */
export function findCurriculumModuleByTitle(
  title: string | null | undefined,
  careerPathId?: string | null,
): CurriculumModuleRef | null {
  const key = titleKey(title);
  if (!key) return null;
  const matches = (ref: CurriculumModuleRef) =>
    titleKey(ref.module.title) === key || (ref.module.legacyTitles ?? []).some((legacy) => titleKey(legacy) === key);
  if (careerPathId) {
    const onPath = MODULE_REFS.find((ref) => ref.careerPathId === careerPathId && matches(ref));
    if (onPath) return onPath;
  }
  return MODULE_REFS.find(matches) ?? null;
}

/** Current title for a stored module title (legacy titles map to their replacement; unknown titles pass through). */
export function canonicalModuleTitle(title: string, careerPathId?: string | null): string {
  return findCurriculumModuleByTitle(title, careerPathId)?.module.title ?? title;
}
