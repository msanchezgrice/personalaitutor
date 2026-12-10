import { jsonError, resolveLearnerRoleLabel } from "@aitutor/shared";
import { runtimeFindProjectBySlug, runtimeFindUserByHandle } from "@/lib/runtime";
import { projectShareImageElement, renderShareImage } from "@/components/proof/share-image";
import { publicShareDisplayUrl } from "@/lib/og/public-share";

/**
 * 1200x630 PNG share image for a project on a published learner profile:
 * project title, its one-line description and the builder, as on the page.
 * Unknown projects (or someone else's) get a JSON 404; a render failure gets
 * a JSON 500.
 */
export async function GET(_req: Request, context: { params: Promise<{ handle: string; projectSlug: string }> }) {
  try {
    const { handle: rawHandle, projectSlug: rawSlug } = await context.params;
    const handle = decodeURIComponent(rawHandle).trim();
    const projectSlug = decodeURIComponent(rawSlug).trim();
    const profile = handle ? await runtimeFindUserByHandle(handle) : null;
    if (!profile || !profile.published) return jsonError("PROFILE_NOT_FOUND", "Profile not found", 404);

    const project = projectSlug ? await runtimeFindProjectBySlug(projectSlug) : null;
    if (!project || project.userId !== profile.id) return jsonError("PROJECT_NOT_FOUND", "Project not found", 404);

    const role = resolveLearnerRoleLabel({ headline: profile.headline, careerPathId: profile.careerPathId });
    return await renderShareImage(
      projectShareImageElement({
        title: project.title,
        line: project.description,
        builder: [profile.name, role].filter(Boolean).join(" · "),
        url: publicShareDisplayUrl({ handle: profile.handle, path: `/projects/${project.slug}` }),
      }),
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : "UNKNOWN";
    return jsonError("PROJECT_OG_FAILED", "Could not render the image", 500, { reason: reason.slice(0, 200) });
  }
}
