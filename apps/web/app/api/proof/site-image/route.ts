import { NextRequest } from "next/server";
import { z } from "zod";
import { jsonError, jsonOk } from "@aitutor/shared";
import { OpenAiImageError, aiDeadlineFor, generateImage } from "@/lib/openai-responses";
import { resolveProofSiteAccess } from "@/lib/proof/site-access";
import { normalizeProofWebsiteConfig, PROOF_WEBSITE_LIMITS } from "@/lib/proof/website-config";
import { getProofWebsiteConfig } from "@/lib/proof/website-store";
import { SITE_IMAGE_HINT_MAX, buildSiteImagePrompt, siteImageAltFor, type SiteImagePromptInput } from "@/lib/proof/site-image-prompt";
import { SITE_IMAGE_BUDGET_UNAVAILABLE, refundSiteImageGeneration, reserveSiteImageGeneration, type SiteImageBudget } from "@/lib/proof/site-image-budget";
import { siteImageStorageAvailable, storeSiteImage } from "@/lib/proof/site-image-storage";
import { SITE_IMAGE_MESSAGES, siteImagesSwitchedOn } from "@/lib/proof/site-image";

/**
 * Generated pictures for the learner's proof site (same access rules as the
 * proof site: signed in + active plan).
 *
 *  POST { target: "cover" | "caseStudy", caseStudyIndex?, hint?, draft? }
 *    -> { url, alt, remainingToday }
 *
 * `draft` is the builder's unsaved design (target title as shown on the page,
 * accent, case studies); without it the saved design is used.
 * `caseStudyIndex` counts the draft's complete case studies (the ones the
 * page shows). Only public fields reach the prompt (site-image-prompt.ts).
 *
 * The route stores the picture and returns its URL; it does not save the
 * design. The builder puts the URL in the unsaved design and the learner
 * publishes it like any other change. Removing a picture is client-side.
 *
 * Error codes (stable, shown by the builder):
 *  SITE_IMAGE_BLOCKED (422), SITE_IMAGE_NOT_ENABLED (503), SITE_IMAGE_UNAVAILABLE (503),
 *  SITE_IMAGE_RATE_LIMITED (429, retryAfterSeconds), SITE_IMAGE_FAILED (502),
 *  SITE_IMAGE_STORE_FAILED (500), CASE_STUDY_NOT_FOUND (400), INVALID_BODY (400, or 413 when too large).
 *
 * The cap counts a picture when it is reserved. The reservation is given back
 * when the picture was never drawn (see `refundable`); a picture that was
 * drawn but could not be stored stays counted, because it was paid for.
 */

const draftSchema = z
  .object({
    targetTitle: z.string().max(PROOF_WEBSITE_LIMITS.targetTitle * 2).optional(),
    accent: z.string().max(20).optional(),
    caseStudies: z.array(z.record(z.unknown())).max(PROOF_WEBSITE_LIMITS.caseStudies * 2).optional(),
  })
  .passthrough();

const bodySchema = z.object({
  target: z.enum(["cover", "caseStudy"]),
  caseStudyIndex: z.number().int().min(0).max(PROOF_WEBSITE_LIMITS.caseStudies - 1).optional(),
  hint: z.string().max(SITE_IMAGE_HINT_MAX).optional(),
  draft: draftSchema.optional(),
});

function rateLimitMessage(budget: Extract<SiteImageBudget, { ok: false }>): string {
  const minutes = Math.max(1, Math.round(budget.retryAfterSeconds / 60));
  const wait = minutes >= 90 ? `about ${Math.round(minutes / 60)} hours` : `about ${minutes} minute${minutes === 1 ? "" : "s"}`;
  return budget.scope === "day"
    ? `You have used today's pictures. Try again in ${wait}.`
    : `You have hit the hourly limit for pictures. Try again in ${wait}.`;
}

/** A full design (six case studies at their text limits) is a few thousand characters. */
const MAX_BODY_CHARS = 48_000;

/**
 * Whether a failed call gives the learner's reservation back. A refused
 * prompt counts (or the cap would not slow someone probing the filter). A
 * timeout or an unreadable answer counts too: the picture may have been
 * drawn and billed. Everything else was never drawn.
 */
function refundable(error: unknown): boolean {
  if (!(error instanceof OpenAiImageError)) return true;
  if (error.kind === "moderation") return false;
  return !(error.detailKind === "timeout" || error.detailKind === "empty");
}

/** Vercel's default, stated so the image deadline below matches it. */
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const deadlineAt = aiDeadlineFor(maxDuration);
  try {
    const access = await resolveProofSiteAccess(req);
    if (!access.ok) return access.response;

    // The body is a small design draft: refuse anything larger before it is parsed.
    const declared = Number(req.headers.get("content-length") ?? "0");
    const raw = Number.isFinite(declared) && declared > MAX_BODY_CHARS ? null : await req.text().catch(() => null);
    if (raw === null || raw.length > MAX_BODY_CHARS) {
      return jsonError("INVALID_BODY", "That request is too large.", 413);
    }
    let json: unknown = null;
    try {
      json = JSON.parse(raw);
    } catch {
      json = null;
    }
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return jsonError("INVALID_BODY", parsed.error.issues[0]?.message ?? "Please check your request and try again.", 400, {
        issues: parsed.error.issues.slice(0, 5),
      });
    }
    const input = parsed.data;

    // Only the public design fields are read; the normalizer drops anything else.
    const design = input.draft
      ? normalizeProofWebsiteConfig(input.draft)
      : ((await getProofWebsiteConfig(access.profile.id)) ?? normalizeProofWebsiteConfig({}));

    let promptInput: SiteImagePromptInput;
    if (input.target === "caseStudy") {
      const study = typeof input.caseStudyIndex === "number" ? design.caseStudies[input.caseStudyIndex] : undefined;
      if (!study) return jsonError("CASE_STUDY_NOT_FOUND", SITE_IMAGE_MESSAGES.CASE_STUDY_NOT_FOUND, 400);
      promptInput = {
        target: "caseStudy",
        targetTitle: design.targetTitle,
        accent: design.accent,
        caseStudy: { title: study.title, context: study.context, approach: study.approach, outcome: study.outcome },
        hint: input.hint,
      };
    } else {
      promptInput = { target: "cover", targetTitle: design.targetTitle, accent: design.accent, hint: input.hint };
    }

    if (!siteImagesSwitchedOn() || !process.env.OPENAI_API_KEY?.trim() || !siteImageStorageAvailable()) {
      return jsonError("SITE_IMAGE_UNAVAILABLE", SITE_IMAGE_MESSAGES.SITE_IMAGE_UNAVAILABLE, 503);
    }

    let budget: SiteImageBudget;
    try {
      budget = await reserveSiteImageGeneration(access.profile.id);
    } catch (error) {
      if (error instanceof Error && error.message === SITE_IMAGE_BUDGET_UNAVAILABLE) {
        return jsonError("SITE_IMAGE_UNAVAILABLE", SITE_IMAGE_MESSAGES.SITE_IMAGE_FAILED, 503);
      }
      throw error;
    }
    if (!budget.ok) {
      return jsonError("SITE_IMAGE_RATE_LIMITED", rateLimitMessage(budget), 429, { scope: budget.scope, retryAfterSeconds: budget.retryAfterSeconds });
    }

    let image: Awaited<ReturnType<typeof generateImage>>;
    try {
      image = await generateImage({
        prompt: buildSiteImagePrompt(promptInput),
        size: "1536x1024",
        feature: input.target === "cover" ? "site-image-cover" : "site-image-case-study",
        deadlineAt,
      });
    } catch (error) {
      const kind = error instanceof OpenAiImageError ? error.kind : "failed";
      const refunded = refundable(error);
      if (refunded) await refundSiteImageGeneration(budget.reservation);
      const remainingToday = budget.remainingDay + (refunded ? 1 : 0);
      if (kind === "moderation") return jsonError("SITE_IMAGE_BLOCKED", SITE_IMAGE_MESSAGES.SITE_IMAGE_BLOCKED, 422, { remainingToday });
      if (kind === "not_enabled") return jsonError("SITE_IMAGE_NOT_ENABLED", SITE_IMAGE_MESSAGES.SITE_IMAGE_NOT_ENABLED, 503);
      if (kind === "config") return jsonError("SITE_IMAGE_UNAVAILABLE", SITE_IMAGE_MESSAGES.SITE_IMAGE_UNAVAILABLE, 503);
      return jsonError("SITE_IMAGE_FAILED", SITE_IMAGE_MESSAGES.SITE_IMAGE_FAILED, 502, { remainingToday });
    }

    let stored: { url: string };
    try {
      stored = await storeSiteImage({ learnerProfileId: access.profile.id, bytes: image.bytes, mimeType: image.mimeType });
    } catch (error) {
      console.error("[proof-site-image] store failed", error instanceof Error ? error.message.slice(0, 200) : error);
      return jsonError("SITE_IMAGE_STORE_FAILED", SITE_IMAGE_MESSAGES.SITE_IMAGE_STORE_FAILED, 500, { remainingToday: budget.remainingDay });
    }

    return jsonOk({ url: stored.url, alt: siteImageAltFor(promptInput), remainingToday: budget.remainingDay });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "UNKNOWN";
    return jsonError("SITE_IMAGE_FAILED", SITE_IMAGE_MESSAGES.SITE_IMAGE_FAILED, 500, { reason: reason.slice(0, 300) });
  }
}
