import { NextRequest } from "next/server";
import { z } from "zod";
import { learnerMatch } from "@/lib/workspace";
import { submittedOnboarding } from "@/lib/workspace-onboarding";
import {
  CAREER_MAP_COOKIE_NAME,
  CAREER_MAP_INPUT_MAX_CHARS,
  CAREER_MAP_INPUT_MIN_CHARS,
  CAREER_MAP_OWNER_COOKIE_NAME,
  isUnchangedStarterText,
  toCareerMapView,
} from "@aitutor/shared";
import { getAuthSeed } from "@/lib/auth";
import { readAttributionFromCookieHeader, serverEventAttributionProps } from "@/lib/attribution";
import { trafficTypeFromCookieHeader } from "@/lib/traffic-type";
import { deliverCareerMapEmailOnce, sendCareerMapFailedEmail } from "@/lib/career-map/email";
import { readCareerMapCookieFromRequest, readCareerMapOwnerCookieFromRequest } from "@/lib/career-map-linking";
import { captureServerPosthogEvent } from "@/lib/posthog-server";
import { jsonError, jsonOk, runtimeGetBillingAccessState } from "@/lib/runtime";
import { getSiteUrl } from "@/lib/site";
import { CAREER_MAP_NOT_WORK_ERROR, CAREER_MAP_UNGROUNDED_ERROR, generateCareerMap } from "@/lib/career-map/generate";
import { aiDeadlineFor } from "@/lib/openai-responses";
import { checkCareerMapRateLimit, hashRequestIp, type CareerMapRateLimitResult } from "@/lib/career-map/rate-limit";
import {
  PREPARED_CAREER_MAP_MODEL,
  addCareerMapOwnerKey,
  claimPreparedCareerMapRecord,
  completeCareerMapRecord,
  createCareerMapRecord,
  deleteCareerMapRecord,
  failCareerMapRecord,
  findCareerMapByToken,
  generateCareerMapOwnerKey,
  hashCareerMapOwnerKey,
  isCareerMapBrowserOwner,
} from "@/lib/career-map/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 240;

const COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

const schema = z.object({
  text: z.string().max(CAREER_MAP_INPUT_MAX_CHARS, `Keep it under ${CAREER_MAP_INPUT_MAX_CHARS.toLocaleString("en-US")} characters`),
  source: z.enum(["paste", "upload", "describe"]),
  onboarding: submittedOnboarding.optional(),
  visitorId: z.string().max(160).optional().nullable(),
  mode: z.enum(["single", "prepare"]).optional().default("single"),
  preparedToken: z.string().trim().min(8).max(200).optional(),
});

function buildHttpOnlyCookie(name: string, value: string) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${COOKIE_MAX_AGE_SECONDS}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (process.env.NODE_ENV === "production") parts.push("Secure");
  return parts.join("; ");
}

function rateLimitedResponse(limit: Exclude<CareerMapRateLimitResult, { ok: true }>) {
  const response = jsonError(
    "CAREER_MAP_RATE_LIMITED",
    limit.scope === "global"
      ? "We have made a lot of maps today. Try again later."
      : "You have made several maps in a short time. Try again later.",
    429,
    { retryAfterSeconds: limit.retryAfterSeconds, scope: limit.scope },
  );
  response.headers.set("retry-after", String(limit.retryAfterSeconds));
  return response;
}

function careerMapCookie(token: string) {
  return buildHttpOnlyCookie(CAREER_MAP_COOKIE_NAME, token);
}

/** `ownerKeys`: the full cookie value, one or more owner keys (see addCareerMapOwnerKey). */
function careerMapOwnerCookie(ownerKeys: string) {
  return buildHttpOnlyCookie(CAREER_MAP_OWNER_COOKIE_NAME, ownerKeys);
}

/**
 * Learner profile id of the signed-in caller, or null. Uses Clerk's session
 * only (getAuthSeed without the request), never the x-user-id header, which a
 * signed-out caller can set on this public route.
 */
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
  } catch (error) {
    console.warn("[career-map] signed-in profile lookup failed", error instanceof Error ? error.message : "unknown");
    return null;
  }
}

/**
 * The response sets the owner cookie, so this must be a request our own page
 * made. A cross-site form post (`text/plain` or urlencoded, no preflight)
 * could otherwise plant a map, and its cookie, in someone else's browser.
 */
function isSameSiteJsonRequest(req: NextRequest): boolean {
  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) return false;
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site" && fetchSite !== "none") return false;
  const origin = req.headers.get("origin");
  if (origin) {
    const ownHosts = [req.headers.get("host"), req.headers.get("x-forwarded-host"), req.nextUrl.host];
    try {
      if (!ownHosts.includes(new URL(origin).host)) return false;
    } catch {
      return false;
    }
  }
  return true;
}

export async function POST(req: NextRequest) {
  // Both model prompts end before the 120 s limit, so a slow model gets our own error.
  const deadlineAt = aiDeadlineFor(240);
  try {
    if (!isSameSiteJsonRequest(req)) {
      return jsonError("INVALID_REQUEST", "Send this request from the career map page", 415, {
        recoveryAction: "Open /map and try again.",
      });
    }
    const parsed = schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return jsonError("INVALID_BODY", parsed.error.issues[0]?.message ?? "Invalid request", 400, {
        issues: parsed.error.issues,
      });
    }
    const text = parsed.data.text.trim();
    if (text.length < CAREER_MAP_INPUT_MIN_CHARS) {
      return jsonError(
        "CAREER_MAP_INPUT_TOO_SHORT",
        `Tell us a bit more: at least ${CAREER_MAP_INPUT_MIN_CHARS} characters about what you did.`,
        400,
        { minChars: CAREER_MAP_INPUT_MIN_CHARS, chars: text.length },
      );
    }

    const ipHash = hashRequestIp(req);
    const learnerProfileId = await resolveSignedInProfileId();

    let record;
    let ownerKeyToSet: string | null = null;
    const isPrepare = parsed.data.mode === "prepare";

    if (parsed.data.preparedToken) {
      const existing = await findCareerMapByToken(parsed.data.preparedToken);
      if (!existing) {
        return jsonError("CAREER_MAP_NOT_FOUND", "We could not find that draft map", 404, {
          recoveryAction: "Try drawing a new map at /map.",
        });
      }
      const cookieToken = readCareerMapCookieFromRequest(req);
      const ownerKey = readCareerMapOwnerCookieFromRequest(req);
      if (!isCareerMapBrowserOwner(existing, { token: cookieToken, ownerKey })) {
        return jsonError("CAREER_MAP_NOT_OWNER", "This map can only be generated from the browser that started it", 403, {
          recoveryAction: "Open /map and start a new map.",
        });
      }
      if (existing.status === "completed" && existing.map) {
        const res = jsonOk({
          token: existing.token,
          mapPath: `/map/${encodeURIComponent(existing.token)}`,
          view: toCareerMapView(existing),
        });
        res.headers.append("set-cookie", careerMapCookie(existing.token));
        return res;
      }
      if (existing.status === "failed") {
        return jsonError("CAREER_MAP_FAILED", "This map draft already finished with an error", 409, {
          recoveryAction: "Try drawing your map again.",
        });
      }
      const claimed = await claimPreparedCareerMapRecord(existing.id);
      if (!claimed) {
        const latest = await findCareerMapByToken(existing.token).catch(() => existing);
        if (latest?.status === "completed" && latest.map) {
          const res = jsonOk({
            token: latest.token,
            mapPath: `/map/${encodeURIComponent(latest.token)}`,
            view: toCareerMapView(latest),
          });
          res.headers.append("set-cookie", careerMapCookie(latest.token));
          return res;
        }
        if (latest?.status === "failed") {
          return jsonError("CAREER_MAP_FAILED", "This map draft already finished with an error", 409, {
            recoveryAction: "Try drawing your map again.",
          });
        }
        return jsonError("CAREER_MAP_ALREADY_IN_PROGRESS", "Your map is already being drawn", 409, {
          recoveryAction: "Wait a few seconds for this draft to finish.",
        });
      }
      // A prepared draft is not billable until it is claimed, so the creation
      // check did not count it. Check again now that it is, or a client could
      // prepare many drafts under the limit and then claim them all.
      const claimLimit = await checkCareerMapRateLimit(ipHash, new Date(), { includesCurrent: true });
      if (!claimLimit.ok) {
        // Keep the attempt on record (it still counts toward the attempt caps).
        await failCareerMapRecord({ id: claimed.id, reason: "RATE_LIMITED" }).catch((error) => {
          console.warn("[career-map] could not close a rate-limited draft", error instanceof Error ? error.message : "unknown");
        });
        return rateLimitedResponse(claimLimit);
      }
      record = claimed;
    } else {
      const ownerKey = generateCareerMapOwnerKey();
      const ownerKeyHash = hashCareerMapOwnerKey(ownerKey);
      // Keep the keys of this browser's earlier maps too: overwriting them
      // would orphan an earlier completed map whenever a later attempt fails.
      ownerKeyToSet = addCareerMapOwnerKey(readCareerMapOwnerCookieFromRequest(req), ownerKey);

      // Record first, then count including this record. Counting first would let
      // a burst of parallel requests all pass before any of them is recorded.
      record = await createCareerMapRecord({
        source: parsed.data.source,
        inputText: text,
        onboarding: parsed.data.onboarding,
        ownerKeyHash,
        model: isPrepare ? PREPARED_CAREER_MAP_MODEL : null,
        visitorId: parsed.data.visitorId ?? null,
        ipHash,
        learnerProfileId,
      });

      // A prepared draft is not billable yet, so the billable counts must not
      // subtract it; a single-mode map is.
      const limit = await checkCareerMapRateLimit(ipHash, new Date(), { includesCurrent: true, currentIsBillable: !isPrepare });
      if (!limit.ok) {
        await deleteCareerMapRecord(record.id).catch((error) => {
          console.warn("[career-map] could not remove a rate-limited record", error instanceof Error ? error.message : "unknown");
        });
        return rateLimitedResponse(limit);
      }
    }

    if (isPrepare) {
      const response = jsonOk({
        prepared: true,
        token: record.token,
        mapPath: `/map/${encodeURIComponent(record.token)}`,
        canCaptureEmail: !learnerProfileId,
      });
      // Set ONLY the owner cookie during prepare so a failed draft never overwrites an older completed mast_cm cookie.
      if (ownerKeyToSet) response.headers.append("set-cookie", careerMapOwnerCookie(ownerKeyToSet));
      return response;
    }

    // Always generate from the persisted inputText so prepared drafts cannot swap payloads.
    const inputTextForGeneration = record.inputText;

    // HARD FAILURE contract: no fallback map. The record is marked failed and
    // the caller gets a clear reason and what to do next.
    let generated;
    try {
      generated = await generateCareerMap({ inputText: inputTextForGeneration, focus: record.onboarding?.quiz?.focus, deadlineAt });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "UNKNOWN";
      await failCareerMapRecord({ id: record.id, reason }).catch(() => undefined);
      const latestOnFail = await findCareerMapByToken(record.token).catch(() => null);
      if (latestOnFail?.email) {
        await sendCareerMapFailedEmail({ to: latestOnFail.email, mapPageUrl: `${getSiteUrl()}/map` }).catch(() => undefined);
      }
      if (reason.startsWith("OPENAI_CONFIG_MISSING")) {
        return jsonError("OPENAI_CONFIG_MISSING", "Career maps are not available right now", 502, {
          reason: reason.slice(0, 300),
          recoveryAction: "Try again later.",
        });
      }
      if (reason.startsWith(CAREER_MAP_NOT_WORK_ERROR)) {
        return jsonError("CAREER_MAP_NOT_WORK", "This text doesn't describe a job, so there is nothing to map", 422, {
          reason: reason.slice(0, 300),
          recoveryAction: "Tell us about a job: your title, what you did most weeks, and one thing you are proud of.",
        });
      }
      const ungrounded = reason.startsWith(CAREER_MAP_UNGROUNDED_ERROR);
      return jsonError(
        "CAREER_MAP_FAILED",
        ungrounded ? "We could not find enough detail about your work to map it" : "We could not build your map right now",
        502,
        {
          reason: reason.slice(0, 300),
          recoveryAction: ungrounded
            ? "Add more detail about what you did: paste your full résumé, or describe at least three specific tasks from your last job in your own words."
            : "Retry in a minute.",
        },
      );
    }

    const completed = await completeCareerMapRecord({
      id: record.id, map: generated.map, model: generated.model,
      onboarding: record.onboarding, examples: generated.examples,
    });

    // If the visitor submitted their email on the loading screen while the map
    // was generating (and may already have closed the tab), claim and dispatch once.
    const latest = await findCareerMapByToken(completed.token).catch(() => completed);
    if (latest?.email && !latest.mapEmailSentAt && completed.map) {
      const mapPath = `/map/${encodeURIComponent(completed.token)}`;
      try {
        await deliverCareerMapEmailOnce({
          id: completed.id,
          to: latest.email,
          map: completed.map,
          mapUrl: `${getSiteUrl()}${mapPath}`,
        });
      } catch (error) {
        console.warn("[career-map] auto-email after wait failed", error instanceof Error ? error.message : "unknown");
      }
    }

    await captureServerPosthogEvent({
      event: "career_map_created",
      distinctId: parsed.data.visitorId?.trim() || learnerProfileId || completed.id,
      insertId: `career_map_created_${completed.id}`,
      properties: {
        funnel: "acquisition_activation",
        career_map_id: completed.id,
        source: completed.source,
        model: completed.model ?? undefined,
        primary_title_id: generated.map.primary.titleId,
        chars: inputTextForGeneration.length,
        // An untouched starter-chip sample: counted here, never sent to ad platforms as a Lead.
        starter_unchanged: isUnchangedStarterText(inputTextForGeneration),
        learner_profile_id: learnerProfileId ?? undefined,
        // The ad that sent the visitor (attribution cookie): utm_*, utm_id, ad_id, fbclid_present.
        ...serverEventAttributionProps(readAttributionFromCookieHeader(req.headers.get("cookie"))),
        traffic_type: trafficTypeFromCookieHeader(req.headers.get("cookie")) ?? undefined,
      },
    });

    const response = jsonOk({
      token: completed.token,
      mapPath: `/map/${encodeURIComponent(completed.token)}`,
      view: toCareerMapView(latest ?? completed),
      // Only the creating browser receives the workspace exercises. Shared GETs use a separate view.
      ...(record.onboarding && { roles: learnerMatch(generated.map, {
        background: record.inputText, years: record.onboarding.years, examples: generated.examples,
      }) }),
    });
    if (ownerKeyToSet || parsed.data.preparedToken) {
      response.headers.append("set-cookie", careerMapCookie(completed.token));
    }
    if (ownerKeyToSet) {
      response.headers.append("set-cookie", careerMapOwnerCookie(ownerKeyToSet));
    }
    return response;
  } catch (error) {
    return jsonError("CAREER_MAP_FAILED", "We could not build your map right now", 500, {
      reason: error instanceof Error ? error.message.slice(0, 300) : "UNKNOWN",
      recoveryAction: "Retry in a minute.",
    });
  }
}
