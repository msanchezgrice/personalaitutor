import "server-only";
import { getAuthSeed } from "./auth";
import { runtimeGetBillingAccessState } from "./runtime";
import { findCareerMapByToken, getLatestCareerMapForProfile, isCareerMapBrowserOwner } from "./career-map/store";
import {
  readCareerMapCookieToken,
  readCareerMapOwnerCookie,
  linkCareerMapsForLearner,
} from "./career-map-linking";
import { hashRequestIp } from "./career-map/rate-limit";

export async function member() {
  const seed = await getAuthSeed();
  if (!seed?.userId) return null;
  const state = await runtimeGetBillingAccessState({ userId: seed.userId, seed });
  if (!state.profile) throw new Error("Missing learner");
  return {
    id: state.profile.id,
    paid: state.accessAllowed,
    name: seed.name?.split(/\s+/)[0] || "",
    handle: state.profile.handle,
    email: seed.email,
  };
}
export async function ownerMap(id?: string) {
  const [token, ownerKey] = await Promise.all([readCareerMapCookieToken(), readCareerMapOwnerCookie()]);
  if (token && ownerKey) {
    const row = await findCareerMapByToken(token);
    if (
      row?.map &&
      (!row.learnerProfileId || row.learnerProfileId === id) &&
      isCareerMapBrowserOwner(row, { token, ownerKey })
    ) {
      if (id && !row.learnerProfileId)
        await linkCareerMapsForLearner({ learnerProfileId: id, cookieToken: token, ownerKey });
      return row;
    }
  }
  return id ? getLatestCareerMapForProfile(id) : null;
}
export function scopeFor(req: Request, user: { id: string } | null) {
  return user ? "user:" + user.id : "guest:" + hashRequestIp(req);
}
export function reply(value: object, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}
export async function requestData(r: Request, limit = 520000) {
  if (
    !r.headers.get("content-type")?.startsWith("application/json") ||
    !["same-origin", "none", null].includes(r.headers.get("sec-fetch-site")) ||
    (r.headers.has("origin") && r.headers.get("origin") !== new URL(r.url).origin) ||
    Number(r.headers.get("content-length")) > limit
  )
    return null;
  const text = await r.text();
  if (text.length > limit) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
