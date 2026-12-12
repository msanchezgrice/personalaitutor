import "server-only";
import type { Project, UserProfile } from "@aitutor/shared";
import { getTutorSessionForProject } from "@/lib/tutor-session";
import { collectPublicArtifacts } from "@/lib/public-profile-proof";

/**
 * Module chip per built project (naming clarity, external QA finding A): the
 * module a project ran comes from its tutor-session snapshot. Missing
 * session = no module, never guessed.
 */
export async function loadModuleTitles(profile: UserProfile, projects: Project[]): Promise<Map<string, string>> {
  const titles = new Map<string, string>();
  const built = new Set(collectPublicArtifacts(projects).map((entry) => entry.projectSlug));
  await Promise.all(
    projects.filter((project) => built.has(project.slug)).map(async (project) => {
      const session = await getTutorSessionForProject({
        projectId: project.id,
        learnerProfileId: profile.id,
        includeCompleted: true,
      }).catch(() => null);
      if (session?.moduleTitle) titles.set(project.id, session.moduleTitle);
    }),
  );
  return titles;
}
