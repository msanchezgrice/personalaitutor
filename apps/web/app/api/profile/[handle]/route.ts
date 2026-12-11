import type { NextRequest } from "next/server";
import type { UserProfile } from "@aitutor/shared";
import { getUserId } from "@/lib/api";
import { getAuthSeed } from "@/lib/auth";
import { jsonError, jsonOk, runtimeFindUserByHandle, runtimeFindUserById } from "@/lib/runtime";

/**
 * Strict public-field allowlist for non-owner viewers of GET /api/profile/[handle].
 * Never exposes contactEmail, stripeCustomerId, acquisition attribution,
 * internal IDs, token counts, or private onboarding goals, nor `headline`:
 * the legacy intake fills it with the person's current job title, which no
 * public surface may show.
 */
function pickPublicProfile(profile: UserProfile) {
  return {
    handle: profile.handle,
    name: profile.name,
    avatarUrl: profile.avatarUrl ?? null,
    bio: profile.bio,
    careerPathId: profile.careerPathId,
    skills: profile.skills,
    tools: profile.tools,
    socialLinks: profile.socialLinks,
    published: profile.published,
  };
}

export async function GET(req: NextRequest, context: { params: Promise<{ handle: string }> }) {
  const { handle } = await context.params;
  const profile = await runtimeFindUserByHandle(handle);
  if (!profile) {
    return jsonError("PROFILE_NOT_FOUND", "Profile was not found", 404);
  }

  const seed = await getAuthSeed(req).catch(() => null);
  const authUserId = seed?.userId ?? getUserId(req);
  const requester = authUserId ? await runtimeFindUserById(authUserId).catch(() => null) : null;
  const isOwner = Boolean(requester && requester.id === profile.id);

  if (!profile.published && !isOwner) {
    return jsonError("PROFILE_NOT_PUBLISHED", "Profile is private and not published", 403, {
      recoveryAction: "Publish profile from dashboard before requesting public endpoint",
    });
  }

  return jsonOk({
    profile: isOwner ? profile : pickPublicProfile(profile),
  });
}
