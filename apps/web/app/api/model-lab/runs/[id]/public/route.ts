import { after, type NextRequest } from "next/server";
import { jsonError, jsonOk } from "@aitutor/shared";
import { z } from "zod";
import { readJsonBody, resolveVoiceModelOwner } from "@/lib/voice-model/access";
import { findCopiedSpan } from "@/lib/voice-model/text";
import { recordModelLabFunnelEvent } from "@/lib/model-lab/funnel";
import { getModelLabRunForOwner, listModelLabCompares, setModelLabRunPublic } from "@/lib/model-lab/store";
import { MODEL_LAB_MAX_PINNED_COMPARES, toModelLabRunView } from "@/lib/model-lab/types";

type Context = { params: Promise<{ id: string }> };

/** Same threshold as the compare route: this many words in a row copied from a sample counts as memorised. */
const COPY_SPAN_WORDS = 12;

const bodySchema = z.object({
  shown: z.boolean(),
  showEval: z.boolean().optional().default(false),
  pinnedCompareIds: z.array(z.string().min(1).max(80)).max(MODEL_LAB_MAX_PINNED_COMPARES).optional().default([]),
});

/**
 * What one finished run shows on the learner's public page. Every part is
 * opt-in: the run itself, the held-out test answers, and up to two of the
 * run's own compares. Works while the lab is switched off, so a learner can
 * always hide a run.
 */
export async function PUT(req: NextRequest, context: Context) {
  try {
    const resolved = await resolveVoiceModelOwner(req);
    if (!resolved.ok) return resolved.response;
    const { id } = await context.params;
    const learnerProfileId = resolved.owner.learnerProfileId;
    const run = await getModelLabRunForOwner({ id, learnerProfileId });
    if (!run) return jsonError("MODEL_LAB_RUN_NOT_FOUND", "That training run was not found.", 404);
    const parsed = bodySchema.safeParse(await readJsonBody(req));
    if (!parsed.success) {
      return jsonError("INVALID_BODY", `Choose whether to show the run, and pin at most ${MODEL_LAB_MAX_PINNED_COMPARES} comparisons.`, 400);
    }
    const { shown, showEval, pinnedCompareIds } = parsed.data;
    if (shown && run.status !== "ready") {
      return jsonError("MODEL_LAB_RUN_NOT_READY", "Only a finished training run can be shown on your page.", 409);
    }
    if (shown && showEval && !run.eval) {
      return jsonError("MODEL_LAB_EVAL_UNAVAILABLE", "Run the held-out test before showing it.", 409);
    }
    const compares = await listModelLabCompares({ runId: run.id, learnerProfileId, limit: 50 });
    const own = new Map(compares.map((c) => [c.id, c]));
    if (pinnedCompareIds.some((compareId) => !own.has(compareId))) {
      return jsonError("MODEL_LAB_COMPARE_NOT_FOUND", "Pin only comparisons from this run.", 400);
    }
    // Samples stay private: an answer that repeats one word for word is not shown publicly.
    const sampleTexts = [...run.trainingPairs.map((pair) => pair.text), ...(run.holdout ? [run.holdout.text] : [])];
    const copies = (text: string | null | undefined) => Boolean(text && findCopiedSpan(text, sampleTexts, COPY_SPAN_WORDS));
    if (shown && pinnedCompareIds.some((compareId) => copies(own.get(compareId)?.tunedOutput) || copies(own.get(compareId)?.baseOutput))) {
      return jsonError(
        "MODEL_LAB_PIN_COPIES_SAMPLE",
        "One of those answers repeats a passage from your samples word for word, so it cannot go on your public page. Pin another comparison.",
        409,
      );
    }
    if (shown && showEval && run.eval && (copies(run.eval.tuned) || copies(run.eval.base))) {
      return jsonError(
        "MODEL_LAB_EVAL_COPIES_SAMPLE",
        "The held-out answers repeat a passage from your samples word for word, so they cannot go on your public page.",
        409,
      );
    }

    try {
      const saved = await setModelLabRunPublic({ run, learnerProfileId, shown, showEval, pinnedCompareIds });
      after(() =>
        recordModelLabFunnelEvent({
          eventKey: "model_lab_public_card_changed",
          learnerProfileId,
          properties: {
            run_id: run.id,
            shown,
            show_eval: saved.run.publicShowEval,
            pinned: pinnedCompareIds.length,
          },
        }),
      );
      return jsonOk({ run: toModelLabRunView(saved.run), compares: saved.compares });
    } catch (error) {
      if (error instanceof Error && error.message === "MODEL_LAB_PUBLIC_UNAVAILABLE") {
        return jsonError("MODEL_LAB_PUBLIC_UNAVAILABLE", "Showing lab runs on your page is not available yet. Try again later.", 503);
      }
      throw error;
    }
  } catch (error) {
    return jsonError("MODEL_LAB_FAILED", "Your public page settings were not saved.", 500, {
      reason: error instanceof Error ? error.message.slice(0, 300) : "UNKNOWN",
    });
  }
}
