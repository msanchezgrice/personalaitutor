import { after, type NextRequest } from "next/server";
import { jsonError, jsonOk } from "@aitutor/shared";
import { z } from "zod";
import { readJsonBody, resolveVoiceModelOwner } from "@/lib/voice-model/access";
import { looksLikeExtractionAttempt } from "@/lib/voice-model/run";
import { findCopiedSpan } from "@/lib/voice-model/text";
import { checkCompareCap } from "@/lib/model-lab/caps";
import { getModelLabConfig, MODEL_LAB_COMPARE_PROMPT_MAX } from "@/lib/model-lab/config";
import { modelLabCallContext, riverSample } from "@/lib/model-lab/river";
import { getModelLabRunForOwner, listModelLabCompares, recordModelLabCompare } from "@/lib/model-lab/store";
import { recordModelLabFunnelEvent } from "@/lib/model-lab/funnel";
import { modelLabErrorResponseFields } from "@/lib/model-lab/train";

export const maxDuration = 300;

type Context = { params: Promise<{ id: string }> };

const bodySchema = z.object({ prompt: z.string().trim().min(3).max(MODEL_LAB_COMPARE_PROMPT_MAX) });

/** Words in a row copied from a training sample that count as memorised. */
const COPY_SPAN_WORDS = 12;

/** The run's saved compares, newest first (so they survive a reload and can be pinned to the public card). */
export async function GET(req: NextRequest, context: Context) {
  try {
    const resolved = await resolveVoiceModelOwner(req);
    if (!resolved.ok) return resolved.response;
    const { id } = await context.params;
    const run = await getModelLabRunForOwner({ id, learnerProfileId: resolved.owner.learnerProfileId });
    if (!run) return jsonError("MODEL_LAB_RUN_NOT_FOUND", "That training run was not found.", 404);
    const compares = await listModelLabCompares({ runId: run.id, learnerProfileId: resolved.owner.learnerProfileId, limit: 20 });
    return jsonOk({ compares });
  } catch (error) {
    return jsonError("MODEL_LAB_FAILED", "The comparisons could not load.", 500, {
      reason: error instanceof Error ? error.message.slice(0, 300) : "UNKNOWN",
    });
  }
}

/** One prompt, answered by the base model and the learner's fine-tuned model. */
export async function POST(req: NextRequest, context: Context) {
  try {
    const config = getModelLabConfig();
    if (!config.enabled) return jsonError("MODEL_LAB_OFF", "The model lab is not switched on yet.", 503);
    const resolved = await resolveVoiceModelOwner(req);
    if (!resolved.ok) return resolved.response;
    const { id } = await context.params;
    const run = await getModelLabRunForOwner({ id, learnerProfileId: resolved.owner.learnerProfileId });
    if (!run) return jsonError("MODEL_LAB_RUN_NOT_FOUND", "That training run was not found.", 404);
    if (run.status !== "ready" || !run.checkpointPath || !run.systemPrompt) {
      return jsonError("MODEL_LAB_RUN_NOT_READY", "This model has not finished training.", 409);
    }
    const parsed = bodySchema.safeParse(await readJsonBody(req));
    if (!parsed.success) return jsonError("INVALID_BODY", `Write a request of 3 to ${MODEL_LAB_COMPARE_PROMPT_MAX} characters.`, 400);
    const prompt = parsed.data.prompt;
    if (looksLikeExtractionAttempt(prompt)) {
      return jsonError("MODEL_LAB_PROMPT_REFUSED", "Ask for new writing, not for the training samples.", 400);
    }
    const cap = await checkCompareCap({ learnerProfileId: resolved.owner.learnerProfileId, config });
    if (!cap.ok) return jsonError(cap.code, cap.message, 429);

    try {
      const result = await riverSample(modelLabCallContext(req), {
        baseModel: run.baseModel,
        system: run.systemPrompt,
        task: prompt,
        checkpointPath: run.checkpointPath,
        includeBase: true,
        timeoutSeconds: 240,
      });
      const compare = await recordModelLabCompare({
        runId: run.id,
        learnerProfileId: resolved.owner.learnerProfileId,
        prompt,
        baseOutput: result.base,
        tunedOutput: result.tuned,
      });
      after(() =>
        recordModelLabFunnelEvent({
          eventKey: "model_lab_compare_run",
          learnerProfileId: resolved.owner.learnerProfileId,
          properties: { run_id: run.id, prompt_chars: prompt.length },
        }),
      );
      const copied = result.tuned
        ? findCopiedSpan(result.tuned, run.trainingPairs.map((pair) => pair.text), COPY_SPAN_WORDS)
        : null;
      return jsonOk({ compare, copiedSpan: copied });
    } catch (error) {
      const failure = modelLabErrorResponseFields(error);
      return jsonError(failure.code, "The comparison did not run. Try again in a minute.", failure.status, {
        reason: failure.message,
      });
    }
  } catch (error) {
    return jsonError("MODEL_LAB_FAILED", "The comparison did not run.", 500, {
      reason: error instanceof Error ? error.message.slice(0, 300) : "UNKNOWN",
    });
  }
}
