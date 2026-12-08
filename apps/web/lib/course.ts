import "server-only";

import type { Project, UserProfile } from "@aitutor/shared";
import { getProofSiteStatus } from "@/lib/proof/site-store";
import { getBuildLogStatus } from "@/lib/build-log/store";
import { countModelLabComparesSince, listModelLabRunsForProfile } from "@/lib/model-lab/store";
import type { ModelLabProgressInput } from "@/lib/model-lab/modules";
import { getVoiceModelStatus, listVoiceModelsForProfile } from "@/lib/voice-model/store";
import { listCompletedTutorSessionModuleTitles } from "@/lib/tutor-session";
import {
  buildCourseView,
  courseModuleIdFromProjectSlug,
  resolveCourseTrackId,
  type CourseView,
} from "@/lib/course-model";

async function safe<T>(label: string, run: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await run();
  } catch (error) {
    console.warn(`[course] ${label} failed`, error instanceof Error ? error.message : error);
    return fallback;
  }
}

async function loadLabProgress(learnerProfileId: string): Promise<ModelLabProgressInput | null> {
  return safe(
    "model lab progress",
    async () => {
      const [models, runs, compares] = await Promise.all([
        listVoiceModelsForProfile(learnerProfileId),
        listModelLabRunsForProfile(learnerProfileId),
        countModelLabComparesSince({ learnerProfileId, sinceIso: "1970-01-01T00:00:00.000Z" }),
      ]);
      return {
        maxSampleCount: Math.max(0, ...models.map((model) => model.sampleCount)),
        hasTrainingPairs: runs.some((run) => run.trainingPairs.length > 0),
        hasReadyRun: runs.some((run) => run.status === "ready"),
        hasEval: runs.some((run) => run.eval !== null),
        hasCompare: compares > 0,
      };
    },
    null,
  );
}

/** Builds the learner's course from what they have done. Never throws: a failed source counts as not done. */
export async function loadCourseForLearner(input: {
  user: Pick<UserProfile, "id" | "careerPathId" | "published">;
  projects: Array<Pick<Project, "slug">>;
  trackId?: string | null;
}): Promise<CourseView> {
  const learnerProfileId = input.user.id;
  const [completedTutorTitles, site, model, log, lab] = await Promise.all([
    safe("tutor sessions", () => listCompletedTutorSessionModuleTitles(learnerProfileId), [] as string[]),
    safe("proof site", () => getProofSiteStatus({ learnerProfileId, published: Boolean(input.user.published) }), null),
    safe("voice model", () => getVoiceModelStatus(learnerProfileId), null),
    safe("build log", () => getBuildLogStatus(learnerProfileId), null),
    loadLabProgress(learnerProfileId),
  ]);
  const startedModuleIds = input.projects
    .map((project) => courseModuleIdFromProjectSlug(project.slug))
    .filter((id): id is string => Boolean(id));

  return buildCourseView(resolveCourseTrackId(input.trackId, input.user.careerPathId), {
    completedTutorTitles,
    startedModuleIds,
    proof: { site: site?.state === "live", model: model?.state === "live", log: log?.state === "live" },
    lab,
  });
}
