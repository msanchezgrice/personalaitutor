import "server-only";

import { resolveLearnerRoleLabel, type Project, type UserProfile } from "@aitutor/shared";
import { getLatestCareerMapForProfile } from "@/lib/career-map/store";
import { listBuildLogPosts } from "@/lib/build-log/store";
import { loadCourseForLearner } from "@/lib/course";
import { courseModuleIdFromProjectSlug, type CourseModuleStatus } from "@/lib/course-model";
import { listModelLabRunsForProfile } from "@/lib/model-lab/store";
import { runtimeListProjectsByUser } from "@/lib/runtime";
import {
  buildFocusModuleBlock,
  buildLearnerContextBlock,
  resolveTutorFocusModule,
  summarizeBuildLogForTutor,
  summarizeCareerMapForTutor,
  summarizeCourseForTutor,
  summarizeModelLabForTutor,
  summarizeProjectsForTutor,
  type TutorFocusModule,
} from "@/lib/tutor-chat/learner-context";
import { summarizeCareerMapForCoach, type TutorCoachContext } from "@/lib/tutor/coach-context";

/**
 * Gathers the signed-in learner's own records for the tutor chat and builds
 * the context blocks (see learner-context.ts). Every read is keyed by the
 * learner's own profile id and failure-isolated: a store error means that
 * section is left out, never that the chat fails.
 */

async function safe<T>(label: string, run: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await run();
  } catch (error) {
    console.warn(`[tutor-chat] ${label} failed`, error instanceof Error ? error.message : error);
    return fallback;
  }
}

export type TutorLearnerContext = {
  contextBlock: string;
  focusModule: TutorFocusModule | null;
  focusBlock: string;
  targetTitle: string | null;
  nextModuleTitle: string | null;
  /** Career Map coaching grounding (grounded=false when no completed map is linked). */
  coach: TutorCoachContext;
};

export async function loadTutorLearnerContext(input: {
  /** The id the request was authenticated with (x-user-id), used for the project list like the course routes do. */
  userId: string;
  profile: UserProfile;
  project: Project | null;
  /** A module id from the page the chat was opened from; falls back to the project's course module. */
  moduleId?: string | null;
}): Promise<TutorLearnerContext> {
  const learnerProfileId = input.profile.id;
  const [mapRecord, projects, posts, runs] = await Promise.all([
    safe("career map", () => getLatestCareerMapForProfile(learnerProfileId), null),
    safe("projects", () => runtimeListProjectsByUser(input.userId), [] as Project[]),
    safe("build log", () => listBuildLogPosts(learnerProfileId), []),
    safe("model lab", () => listModelLabRunsForProfile(learnerProfileId, 3), []),
  ]);
  // Defence in depth: only the learner's own projects count, whatever the store returned.
  const ownProjects = projects.filter((project) => project.userId === learnerProfileId);
  const course = await safe("course", () => loadCourseForLearner({ user: input.profile, projects: ownProjects }), null);

  const completedMap = mapRecord?.status === "completed" ? mapRecord.map : null;
  const map = summarizeCareerMapForTutor(completedMap);
  const courseContext = summarizeCourseForTutor(course);
  const coach = summarizeCareerMapForCoach(completedMap, {
    activeTrack: courseContext?.trackName ?? null,
    activeProjectTitle: input.project?.title ?? null,
  });

  const moduleId = input.moduleId || courseModuleIdFromProjectSlug(input.project?.slug) || null;
  const status: CourseModuleStatus | null =
    course?.levels.flatMap((level) => level.modules).find((module) => module.id === moduleId)?.status ?? null;
  const focusModule = resolveTutorFocusModule(moduleId, status);

  const contextBlock = buildLearnerContextBlock({
    learner: {
      name: input.profile.name,
      roleLabel: resolveLearnerRoleLabel({ headline: input.profile.headline, careerPathId: input.profile.careerPathId }),
    },
    map,
    course: courseContext,
    project: input.project ? { title: input.project.title, state: input.project.state } : null,
    buildLog: summarizeBuildLogForTutor(posts),
    projects: summarizeProjectsForTutor(ownProjects),
    modelLab: summarizeModelLabForTutor(runs),
  });

  return {
    contextBlock,
    focusModule,
    focusBlock: buildFocusModuleBlock(focusModule),
    targetTitle: map?.newTitle ?? null,
    nextModuleTitle: courseContext?.nextModuleTitle ?? null,
    coach,
  };
}

/** The career map target title and coaching context, for the chat page's Coach Context strip and chips. */
export async function loadTutorStarterContext(
  learnerProfileId: string,
  extra: { activeTrack?: string | null; activeProjectTitle?: string | null } = {},
): Promise<{ targetTitle: string | null; coach: TutorCoachContext }> {
  const record = await safe("career map", () => getLatestCareerMapForProfile(learnerProfileId), null);
  const completedMap = record?.status === "completed" ? record.map : null;
  const map = summarizeCareerMapForTutor(completedMap);
  return { targetTitle: map?.newTitle ?? null, coach: summarizeCareerMapForCoach(completedMap, extra) };
}
