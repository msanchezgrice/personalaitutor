import { NextRequest } from "next/server";
import { z } from "zod";
import { getUserId } from "@/lib/api";
import { requireBillingAccess } from "@/lib/billing-access";
import { jsonError, jsonOk } from "@/lib/runtime";
import { startCourseModuleProject } from "@/lib/course-projects";

const schema = z.object({ moduleId: z.string().min(2).max(80) });

/** Start (or reopen) a course module: its project becomes the active project, then the learner goes to the workbench. */
export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonError("INVALID_BODY", "Invalid course module", 400);

  const userId = getUserId(req);
  if (!userId) return jsonError("UNAUTHENTICATED", "Sign in required", 401);
  const access = await requireBillingAccess({ userId });
  if (!access.ok) return access.response;

  try {
    const result = await startCourseModuleProject({ userId, moduleId: parsed.data.moduleId });
    if (!result.ok) {
      const status = result.code === "MODULE_NOT_FOUND" ? 404 : result.code === "USER_NOT_FOUND" ? 404 : 500;
      return jsonError(result.code, "Could not start this module", status);
    }
    return jsonOk(
      { project: { id: result.project.id, slug: result.project.slug }, created: result.created, alreadyBuilt: result.alreadyBuilt, next: "/dashboard/projects" },
      { status: result.created ? 201 : 200 },
    );
  } catch (error) {
    return jsonError("COURSE_START_FAILED", "Could not start this module", 500, {
      reason: error instanceof Error ? error.message : "UNKNOWN",
    });
  }
}
