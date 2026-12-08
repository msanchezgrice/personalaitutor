import { NextRequest } from "next/server";
import { z } from "zod";
import { getCareerPath } from "@aitutor/shared";
import { getUserId } from "@/lib/api";
import { requireBillingAccess } from "@/lib/billing-access";
import { jsonError, jsonOk, runtimeUpdateProfile } from "@/lib/runtime";

const schema = z.object({ careerPathId: z.string().min(2).max(60) });

/** Switch the learner's course track (their career path). Completed modules stay completed. */
export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success || !getCareerPath(parsed.data.careerPathId)) {
    return jsonError("INVALID_TRACK", "Unknown track", 400);
  }
  const userId = getUserId(req);
  if (!userId) return jsonError("UNAUTHENTICATED", "Sign in required", 401);
  const access = await requireBillingAccess({ userId });
  if (!access.ok) return access.response;

  const profile = await runtimeUpdateProfile(userId, { careerPathId: parsed.data.careerPathId });
  if (!profile) return jsonError("USER_NOT_FOUND", "Profile not found", 404);
  return jsonOk({ careerPathId: profile.careerPathId });
}
