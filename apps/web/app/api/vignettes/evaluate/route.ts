import { NextRequest } from "next/server";
import { z } from "zod";
import { jsonError, jsonOk } from "@aitutor/shared";
import { callOpenAiResponses, resolveOpenAiFastModel } from "@/lib/openai-responses";
import { getVignetteBySlug } from "@/lib/vignettes/catalog";
import {
  VIGNETTE_RESPONSE_MAX_CHARS,
  VIGNETTE_RESPONSE_MIN_CHARS,
  buildVignetteAiPrompt,
  evaluateVignetteHeuristic,
  parseVignetteAiEvaluation,
} from "@/lib/vignettes/evaluate";
import { takeVignetteAiSlot, vignetteClientKey } from "@/lib/vignettes/rate-limit";
import type { VignetteEvaluation } from "@/lib/vignettes/types";

/**
 * POST /api/vignettes/evaluate  { slug, response }
 *   -> { evaluation, flaws, reference }
 *
 * Public (signed-in learners and visitors). Grades with the LLM when a key is
 * configured and the caller is under the per-client limit; otherwise, or when
 * the model call or its JSON fails, with the deterministic rubric grader, so
 * the learner always gets a scorecard. `evaluation.source` says which one.
 * Nothing is stored server-side; the runner keeps progress in the browser.
 */

const bodySchema = z.object({
  slug: z.string().trim().min(1).max(120),
  response: z
    .string()
    .trim()
    .min(VIGNETTE_RESPONSE_MIN_CHARS, "Write a bit more before evaluating: name the flaws, your rule and who decides.")
    .max(VIGNETTE_RESPONSE_MAX_CHARS, `Keep your response under ${VIGNETTE_RESPONSE_MAX_CHARS.toLocaleString("en-US")} characters.`),
});

function isJsonRequest(req: NextRequest): boolean {
  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) return false;
  const fetchSite = req.headers.get("sec-fetch-site");
  return !fetchSite || fetchSite === "same-origin" || fetchSite === "same-site" || fetchSite === "none";
}

export async function POST(req: NextRequest) {
  try {
    if (!isJsonRequest(req)) {
      return jsonError("INVALID_REQUEST", "Send the response as JSON from the vignette page.", 415);
    }
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return jsonError("INVALID_BODY", parsed.error.issues[0]?.message ?? "Please check your response and try again.", 400);
    }
    const vignette = getVignetteBySlug(parsed.data.slug);
    if (!vignette) {
      return jsonError("VIGNETTE_NOT_FOUND", "That vignette doesn't exist.", 404);
    }
    const response = parsed.data.response;

    let evaluation: VignetteEvaluation | null = null;
    let graderNote: string | null = null;
    if (!process.env.OPENAI_API_KEY?.trim()) {
      graderNote = "Scored by the built-in rubric grader.";
    } else if (!takeVignetteAiSlot(vignetteClientKey(req))) {
      graderNote = "You've run a lot of evaluations in a few minutes, so this one was scored by the built-in rubric grader.";
    } else {
      try {
        const raw = await callOpenAiResponses({
          prompt: buildVignetteAiPrompt(vignette, response),
          model: resolveOpenAiFastModel(),
          tier: "background",
          feature: "vignette-grader",
          temperature: 0.1,
          textFormat: { type: "json_object" },
          maxOutputTokens: 4000,
        });
        evaluation = parseVignetteAiEvaluation(raw, vignette, response);
        if (!evaluation) graderNote = "The AI grader's answer couldn't be read, so this was scored by the built-in rubric grader.";
      } catch (error) {
        console.error("[vignettes] AI evaluation failed", error instanceof Error ? error.message.slice(0, 200) : error);
        graderNote = "The AI grader is busy, so this was scored by the built-in rubric grader.";
      }
    }
    if (!evaluation) {
      evaluation = evaluateVignetteHeuristic(vignette, response);
      if (graderNote) evaluation.notes = [graderNote, ...evaluation.notes];
    }

    const caught = new Set(evaluation.flawsCaught);
    return jsonOk({
      evaluation,
      flaws: vignette.flaws.map((flaw) => ({
        id: flaw.id,
        label: flaw.label,
        evidence: flaw.evidence,
        why: flaw.why,
        caught: caught.has(flaw.id),
      })),
      reference: vignette.reference,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "UNKNOWN";
    return jsonError("VIGNETTE_EVALUATE_FAILED", "We couldn't score that response just now. Try again in a moment.", 500, {
      reason: reason.slice(0, 200),
    });
  }
}
