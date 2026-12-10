import { NextRequest } from "next/server";
import { z } from "zod";
import { jsonError, jsonOk } from "@aitutor/shared";
import { ensureLiveTitleCounts } from "@/lib/career-catalog/live-counts";
import { RESUME_UPDATER_NO_FAMILY_MESSAGE, pickResumeUpdaterFamilies, toFamilyView } from "@/lib/resume-updater/families";
import { RESUME_UPDATER_INVALID_OUTPUT, generateResumeUpdate } from "@/lib/resume-updater/generate";
import { RESUME_UPDATER_MAX_INPUT_CHARS, parseResumeUpdaterInput } from "@/lib/resume-updater/input";
import { consumeResumeUpdaterRateLimit, hashResumeUpdaterClient } from "@/lib/resume-updater/rate-limit";

/**
 * POST /api/tools/resume-updater: the free lookup of what old résumé lines are
 * called now (build spec §4, reworked 2026-12-10). The URL keeps its old name.
 *
 * Body (JSON): { text: string (one résumé line per line, ≤ 12 lines, ≤ 4,000
 * characters), title?: string (≤ 80 characters) }.
 *
 * Response: { result: { kind: "result", rows, families } } where each row is
 * the person's line as written plus, when it matches, the catalog task name
 * (`postedAs`), the job title it belongs to with its dated count, one tool
 * postings ask for and the catalog's `whatChanged`. No reworded line is
 * returned. Pages built before the change read `match.updatedBullet`, which is
 * now absent: they fall back to "left as it is" and do not break.
 *
 * Résumé text is not stored and not logged: it lives only for this request.
 * The rate-limit row holds a scope, a hashed client key and a time.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const schema = z.object({
  // A little room over the limit so the parser can give the clear "too long" message.
  text: z.string().max(RESUME_UPDATER_MAX_INPUT_CHARS * 4, "That is far too much text: paste up to 12 résumé lines."),
  title: z.string().max(400).optional().nullable(),
});

/** Only our own page may call this (JSON, same site), like POST /api/career-map. */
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
  if (!isSameSiteJsonRequest(req)) {
    return jsonError("INVALID_REQUEST", "Send this request from the résumé lookup page", 415, {
      recoveryAction: "Open /tools/resume-updater and try again.",
    });
  }
  // Model calls must end before the platform stops this request (maxDuration, less a margin for the reply).
  const requestDeadlineAt = Date.now() + (maxDuration - 9) * 1000;
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return jsonError("INVALID_BODY", parsed.error.issues[0]?.message ?? "Invalid request", 400);
  }
  const input = parseResumeUpdaterInput({ text: parsed.data.text, title: parsed.data.title });
  if (!input.ok) return jsonError(input.code, input.message, 400);

  // Newest posting counts first, so offerable families and count lines are current. Never throws.
  await ensureLiveTitleCounts();

  const families = pickResumeUpdaterFamilies({ lines: input.lines.map((line) => line.text), title: input.title });
  if (!families.length) {
    // Deterministic, no model call, so it does not use up a run.
    return jsonOk({ result: { kind: "no-family", message: RESUME_UPDATER_NO_FAMILY_MESSAGE, rows: [], families: [] } });
  }

  let limit;
  try {
    limit = await consumeResumeUpdaterRateLimit(hashResumeUpdaterClient(req));
  } catch (error) {
    console.warn("[resume-updater] rate limit store unavailable", error instanceof Error ? error.message.slice(0, 120) : "unknown");
    return jsonError("RESUME_UPDATER_UNAVAILABLE", "The résumé lookup is not available right now", 503, { recoveryAction: "Try again in a few minutes." });
  }
  if (!limit.ok) {
    const response = jsonError(
      "RESUME_UPDATER_RATE_LIMITED",
      limit.scope === "global"
        ? "The résumé lookup has had a lot of use today. Try again later."
        : limit.scope === "day"
          ? `You have used the résumé lookup ${limit.limit} times today, the daily limit. Try again tomorrow, or draw your free Career Map.`
          : "You have looked up several sets of lines in a few minutes. Wait a few minutes and try again.",
      429,
      { retryAfterSeconds: limit.retryAfterSeconds, scope: limit.scope },
    );
    response.headers.set("retry-after", String(limit.retryAfterSeconds));
    return response;
  }

  try {
    const generated = await generateResumeUpdate({ lines: input.lines, families, deadlineAt: requestDeadlineAt });
    return jsonOk({
      result: {
        kind: "result",
        rows: generated.rows,
        families: families.map(toFamilyView),
      },
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "UNKNOWN";
    if (reason.startsWith("OPENAI_CONFIG_MISSING")) {
      return jsonError("RESUME_UPDATER_UNAVAILABLE", "The résumé lookup is not available right now", 502, { recoveryAction: "Try again later." });
    }
    // Only the error code is kept: an upstream error body is never echoed or logged.
    const code = reason.startsWith(RESUME_UPDATER_INVALID_OUTPUT) ? RESUME_UPDATER_INVALID_OUTPUT : reason.split(":").slice(0, 2).join(":").slice(0, 60);
    console.warn("[resume-updater] generation failed", code);
    return jsonError("RESUME_UPDATER_FAILED", "We could not look up these lines right now. Try again in a minute.", 502, {
      recoveryAction: "Try again in a minute.",
    });
  }
}
