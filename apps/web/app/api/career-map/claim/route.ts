import { NextResponse, type NextRequest } from "next/server";
import { getAuthSeed } from "@/lib/auth";
import { readCareerMapCookieFromRequest, readCareerMapOwnerCookieFromRequest } from "@/lib/career-map-linking";
import { readCareerMapClaimMapId, verifyCareerMapClaim } from "@/lib/career-map/claim-token";
import {
  findCareerMapById,
  findCareerMapByToken,
  getLatestCareerMapForProfile,
  isCareerMapBrowserOwner,
  linkCareerMapByClaim,
  linkCareerMapByToken,
} from "@/lib/career-map/store";
import { runtimeGetBillingAccessState } from "@/lib/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Where every outcome lands: the paid hub, which shows the map once it is linked. */
const DESTINATION = "/dashboard/proof";

type CareerMapClaimOutcome = "owner_cookie" | "signed_claim" | "none";

function redirectTo(req: NextRequest, path: string) {
  const response = NextResponse.redirect(new URL(path, req.nextUrl.origin), 303);
  response.headers.set("cache-control", "no-store");
  return response;
}

/**
 * Learner profile id of the signed-in caller, or null. Clerk session only,
 * never the x-user-id header (this route is public in proxy.ts).
 */
async function resolveSignedInProfileId(): Promise<{ signedIn: boolean; profileId: string | null }> {
  const seed = await getAuthSeed().catch(() => null);
  if (!seed?.userId) return { signedIn: false, profileId: null };
  try {
    const billing = await runtimeGetBillingAccessState({
      userId: seed.userId,
      seed: {
        name: seed.name,
        email: seed.email,
        avatarUrl: seed.avatarUrl ?? null,
        handleBase: seed.handleBase,
      },
    });
    return { signedIn: true, profileId: billing.profile?.id ?? null };
  } catch (error) {
    console.warn("[career-map] claim: profile lookup failed", error instanceof Error ? error.message : "unknown");
    return { signedIn: true, profileId: null };
  }
}

/**
 * GET /api/career-map/claim?claim=… — the sign-up `redirect_url` for a map's
 * owner. Links the map to the new account, then sends the learner on to
 * Proof Studio. Never links on the share token alone:
 *  1. Owner cookie: the browser that drew the map proves it with its
 *     `mast_cm_owner` key (the same rule as the dashboard's cookie linking).
 *  2. Signed claim: when that cookie is gone, a valid, unexpired claim
 *     (lib/career-map/claim-token.ts) links the map, but only if the map is
 *     still unlinked and the account has no map yet.
 * Any other case links nothing and still redirects.
 */
export async function GET(req: NextRequest) {
  const claim = req.nextUrl.searchParams.get("claim");
  const { signedIn, profileId } = await resolveSignedInProfileId();
  if (!signedIn) {
    const back = `${req.nextUrl.pathname}${req.nextUrl.search}`;
    return redirectTo(req, `/sign-up?redirect_url=${encodeURIComponent(back)}&from=map`);
  }
  if (!profileId) return redirectTo(req, DESTINATION);

  let outcome: CareerMapClaimOutcome = "none";
  try {
    const cookieToken = readCareerMapCookieFromRequest(req);
    const ownerKey = readCareerMapOwnerCookieFromRequest(req);
    const claimedId = readCareerMapClaimMapId(claim);
    const record = claimedId
      ? await findCareerMapById(claimedId)
      : cookieToken
        ? await findCareerMapByToken(cookieToken)
        : null;

    if (record && ownerKey && isCareerMapBrowserOwner(record, { token: cookieToken, ownerKey })) {
      const linked = await linkCareerMapByToken({ token: record.token, learnerProfileId: profileId, ownerKey });
      if (linked?.learnerProfileId === profileId) outcome = "owner_cookie";
    }

    if (outcome === "none" && record && !record.learnerProfileId && verifyCareerMapClaim(claim) === record.id) {
      const existingMap = await getLatestCareerMapForProfile(profileId);
      if (!existingMap) {
        const linked = await linkCareerMapByClaim({ id: record.id, learnerProfileId: profileId });
        if (linked?.learnerProfileId === profileId) outcome = "signed_claim";
      }
    }
  } catch (error) {
    console.warn("[career-map] claim failed", error instanceof Error ? error.message : "unknown");
  }

  const response = redirectTo(req, DESTINATION);
  response.headers.set("x-career-map-claim", outcome);
  return response;
}
