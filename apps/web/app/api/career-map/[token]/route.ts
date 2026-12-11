import { CAREER_MAP_COOKIE_NAME, CAREER_MAP_OWNER_COOKIE_NAME, toCareerMapView, toCareerMapVisitorView } from "@aitutor/shared";
import { getAuthSeed } from "@/lib/auth";
import { jsonError, jsonOk, runtimeGetBillingAccessState } from "@/lib/runtime";
import { readCareerMapCookieFromRequest, readCareerMapOwnerCookieFromRequest } from "@/lib/career-map-linking";
import { deleteCareerMapRecord, findCareerMapByToken, isCareerMapBrowserOwner } from "@/lib/career-map/store";

function clearCookie(name: string): string {
  const parts = [`${name}=`, "Path=/", "Max-Age=0", "HttpOnly", "SameSite=Lax"];
  if (process.env.NODE_ENV === "production") parts.push("Secure");
  return parts.join("; ");
}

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

/**
 * GET -> `{ ok, view }`. The view never includes the input text, email or ip hash.
 * The map's browser owner (same rule as the /map/[token] page:
 * `isCareerMapBrowserOwner`) gets the whole map; anyone else holding the share
 * token gets it without the previous title, previous field, translation rows
 * and neighbouring old titles, and with the general proof plan in place of the
 * person's own (`toCareerMapVisitorView`).
 */
export async function GET(req: Request, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    const record = await findCareerMapByToken(safeDecode(token ?? ""));
    if (!record) {
      return jsonError("CAREER_MAP_NOT_FOUND", "We could not find that map", 404, {
        recoveryAction: "Check the link, or make a new map at /map.",
      });
    }
    const isOwner = isCareerMapBrowserOwner(record, {
      token: readCareerMapCookieFromRequest(req),
      ownerKey: readCareerMapOwnerCookieFromRequest(req),
    });
    return jsonOk({ view: isOwner ? toCareerMapView(record) : toCareerMapVisitorView(record) });
  } catch (error) {
    return jsonError("CAREER_MAP_READ_FAILED", "We could not load that map", 500, {
      reason: error instanceof Error ? error.message.slice(0, 300) : "UNKNOWN",
      recoveryAction: "Retry in a minute.",
    });
  }
}

/**
 * DELETE -> `{ ok, deleted: true }`. Removes the stored career map and raw
 * résumé text for its browser owner (`mast_cm_owner` HttpOnly owner-key cookie
 * verified against `ownerKeyHash`) or the signed-in account linked to that map.
 * Holding only the shareable `token` (even in `mast_cm`) is never sufficient.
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
    const ownerKey = readCareerMapOwnerCookieFromRequest(req);
    const ownedByCookie = isCareerMapBrowserOwner(record, { token: cookieToken, ownerKey });
    const signedInProfileId = ownedByCookie ? null : await resolveSignedInProfileId();
    const ownedByProfile = Boolean(signedInProfileId && record.learnerProfileId && signedInProfileId === record.learnerProfileId);

    if (!ownedByCookie && !ownedByProfile) {
      return jsonError("CAREER_MAP_NOT_OWNER", "This map can only be deleted from the browser or account that created it", 403, {
        recoveryAction: "Open the map in the browser you created it with, or sign in to the linked account.",
      });
    }

    await deleteCareerMapRecord(record.id);

    const response = jsonOk({ deleted: true });
    if (ownedByCookie || cookieToken === record.token) {
      response.headers.append("set-cookie", clearCookie(CAREER_MAP_COOKIE_NAME));
      response.headers.append("set-cookie", clearCookie(CAREER_MAP_OWNER_COOKIE_NAME));
    }
    return response;
  } catch (error) {
    return jsonError("CAREER_MAP_DELETE_FAILED", "We could not delete that map right now", 500, {
      reason: error instanceof Error ? error.message.slice(0, 300) : "UNKNOWN",
      recoveryAction: "Retry in a minute.",
    });
  }
}
