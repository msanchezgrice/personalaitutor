import "server-only";

import { COURSE_LEVELS, findProjectById as memFindProjectById, getCurriculumModuleById, type Project } from "@aitutor/shared";
import { runtimeCreateProject, runtimeFindUserById, runtimeListProjectsByUser } from "@/lib/runtime";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { courseModuleIdFromProjectSlug, courseProjectSlug } from "@/lib/course-model";

/**
 * Starting a course module (course rebuild 2026-12-08): every tutor-run module
 * gets its own project, slug "course-<moduleId>", so the workbench, tutor
 * session and generated artifact all run that module. Starting it again reuses
 * the project and makes it the active one (the dashboard picks the open
 * project touched last). Nothing is deleted.
 */

function persistenceMode(): "memory" | "supabase" {
  const explicit = process.env.PERSISTENCE_MODE?.toLowerCase();
  if (explicit === "memory" || explicit === "supabase") return explicit;
  if (explicit) throw new Error("PERSISTENCE_MODE_INVALID");
  const hasSupabaseCreds = Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY),
  );
  if (hasSupabaseCreds) return "supabase";
  throw new Error("PERSISTENCE_MODE_REQUIRED");
}

async function touchProject(project: Project): Promise<void> {
  const now = new Date().toISOString();
  // A reopened project that was archived goes back to planned; built work stays built.
  const state = project.state === "archived" ? "planned" : project.state;
  if (persistenceMode() === "memory") {
    const stored = memFindProjectById(project.id);
    if (stored) {
      stored.updatedAt = now;
      stored.state = state;
    }
    return;
  }
  const { error } = await getSupabaseAdminClient()
    .from("projects")
    .update({ updated_at: now, state })
    .eq("id", project.id);
  if (error) throw new Error(`COURSE_PROJECT_TOUCH_FAILED:${error.message}`);
}

export type StartCourseModuleResult =
  | { ok: true; project: Project; created: boolean; alreadyBuilt: boolean }
  | { ok: false; code: "MODULE_NOT_FOUND" | "NOT_TUTOR_MODULE" | "USER_NOT_FOUND" | "PROJECT_CREATE_FAILED" };

export async function startCourseModuleProject(input: { userId: string; moduleId: string }): Promise<StartCourseModuleResult> {
  const ref = getCurriculumModuleById(input.moduleId);
  if (!ref) return { ok: false, code: "MODULE_NOT_FOUND" };
  const profile = await runtimeFindUserById(input.userId);
  if (!profile) return { ok: false, code: "USER_NOT_FOUND" };

  const projects = await runtimeListProjectsByUser(input.userId);
  const existing = projects.find((project) => courseModuleIdFromProjectSlug(project.slug) === ref.module.id);
  if (existing) {
    await touchProject(existing);
    const alreadyBuilt = existing.state === "built" || existing.state === "showcased";
    return { ok: true, project: existing, created: false, alreadyBuilt };
  }

  const level = COURSE_LEVELS.find((entry) => entry.id === ref.level);
  const project = await runtimeCreateProject({
    userId: input.userId,
    title: ref.module.title,
    description: `${level ? `Level ${level.number}, ${level.title}. ` : ""}${ref.module.playbook.expectedOutput}`,
    slug: courseProjectSlug(ref.module.id),
  });
  if (!project) return { ok: false, code: "PROJECT_CREATE_FAILED" };
  return { ok: true, project, created: true, alreadyBuilt: false };
}
