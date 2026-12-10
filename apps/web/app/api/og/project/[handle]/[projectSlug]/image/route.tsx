import { jsonError } from "@aitutor/shared";
import { runtimeFindUserByHandle, runtimeListProjectsByUser } from "@/lib/runtime";
import { projectShareImageElement, renderShareImage } from "@/components/proof/share-image";
import { publicProfileShareTitle, publicShareDisplayUrl, shareRouteParam } from "@/lib/og/public-share";

/**
 * 1200x630 PNG share image for a project on a published learner profile:
 * project title, its one-line description and the builder, as on the page.
 * Unknown projects (or someone else's) get a JSON 404; a render failure gets
 * a JSON 500.
 */
export async function GET(_req: Request, context: { params: Promise<{ handle: string; projectSlug: string }> }) {
  try {
    const { handle: rawHandle, projectSlug: rawSlug } = await context.params;
    const handle = shareRouteParam(rawHandle);
    const projectSlug = shareRouteParam(rawSlug);
    const profile = handle ? await runtimeFindUserByHandle(handle) : null;
    if (!profile || !profile.published) return jsonError("PROFILE_NOT_FOUND", "Profile not found", 404);

    // Slugs are unique per learner, not across learners: look inside this learner's projects, as the page does.
    const projects = projectSlug ? await runtimeListProjectsByUser(profile.id) : [];
    const project = projects.find((entry) => entry.slug === projectSlug) ?? null;
    if (!project) return jsonError("PROJECT_NOT_FOUND", "Project not found", 404);

    // The same public title as the profile and its share image, never the onboarding job title.
    const role = await publicProfileShareTitle(profile);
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
