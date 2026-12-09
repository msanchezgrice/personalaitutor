import { toCareerMapView } from "@aitutor/shared";
import { getAuthSeed } from "@/lib/auth";
import { jsonError, jsonOk, runtimeGetBillingAccessState } from "@/lib/runtime";
import { readCareerMapCookieFromRequest } from "@/lib/career-map-linking";
import {
  clearCareerMapCookie,
  parseRecentCareerMapsCookie,
  serializeRecentCareerMapsCookie,
} from "@/lib/career-map/recent";
import { deleteCareerMapRecord, findCareerMapByToken } from "@/lib/career-map/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

async function resolveSignedInProfileId(): Promise<string | null> {
  try {
    const seed = await getAuthSeed().catch(() => null);
    if (!seed?.userId) return null;
    const billing = await runtimeGetBillingAccessState({
      userId: seed.userId,
      seed: {
        name: seed.name,
        email: seed.email,
        avatarUrl: seed.avatarUrl ?? null,
        handleBase: seed.handleBase,
      },
    });
    return billing.profile?.id ?? null;
  } catch {
    return null;
  }
}

/** GET -> `{ ok, view }`. The view never includes the input text, email or ip hash. */
export async function GET(_req: Request, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    const record = await findCareerMapByToken(safeDecode(token ?? ""));
    if (!record) {
      return jsonError("CAREER_MAP_NOT_FOUND", "We could not find that map", 404, {
        recoveryAction: "Check the link, or make a new map at /map.",
      });
    }
    return jsonOk({ view: toCareerMapView(record) });
  } catch (error) {
    return jsonError("CAREER_MAP_READ_FAILED", "We could not load that map", 500, {
      reason: error instanceof Error ? error.message.slice(0, 300) : "UNKNOWN",
      recoveryAction: "Retry in a minute.",
    });
  }
}

/**
 * DELETE -> `{ ok, deleted: true }`. Removes the stored career map and raw
 * résumé text for its browser owner (`mast_cm` / `mast_cm_recent` cookie) or
 * the signed-in account linked to that map.
 */
export async function DELETE(req: Request, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    const record = await findCareerMapByToken(safeDecode(token ?? ""));
    if (!record) {
      return jsonError("CAREER_MAP_NOT_FOUND", "We could not find that map", 404, {
        recoveryAction: "This map may already have been deleted.",
      });
    }

    const cookieToken = readCareerMapCookieFromRequest(req);
    const recentEntries = parseRecentCareerMapsCookie(req.headers.get("cookie"));
    const ownedByCookie = cookieToken === record.token || recentEntries.some((entry) => entry.token === record.token);
    const signedInProfileId = ownedByCookie ? null : await resolveSignedInProfileId();
    const ownedByProfile = Boolean(signedInProfileId && record.learnerProfileId && signedInProfileId === record.learnerProfileId);

    if (!ownedByCookie && !ownedByProfile) {
      return jsonError("CAREER_MAP_NOT_OWNER", "This map can only be deleted from the browser or account that created it", 403, {
        recoveryAction: "Open the map in the browser you created it with, or sign in to the linked account.",
      });
    }

    await deleteCareerMapRecord(record.id);

    const response = jsonOk({ deleted: true });
    if (cookieToken === record.token) {
      response.headers.append("set-cookie", clearCareerMapCookie());
    }
    const remainingRecent = recentEntries.filter((entry) => entry.token !== record.token);
    if (remainingRecent.length !== recentEntries.length) {
      response.headers.append("set-cookie", serializeRecentCareerMapsCookie(remainingRecent));
    }
    return response;
  } catch (error) {
    return jsonError("CAREER_MAP_DELETE_FAILED", "We could not delete that map right now", 500, {
      reason: error instanceof Error ? error.message.slice(0, 300) : "UNKNOWN",
      recoveryAction: "Retry in a minute.",
    });
  }
}
