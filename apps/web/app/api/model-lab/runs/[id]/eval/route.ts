import type { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@aitutor/shared";
import { resolveVoiceModelOwner } from "@/lib/voice-model/access";
import { getModelLabConfig } from "@/lib/model-lab/config";
import { modelLabCallContext } from "@/lib/model-lab/river";
import { getModelLabRunForOwner } from "@/lib/model-lab/store";
import { modelLabErrorResponseFields, runModelLabEval } from "@/lib/model-lab/train";
import { toModelLabRunView } from "@/lib/model-lab/types";

export const maxDuration = 300;

type Context = { params: Promise<{ id: string }> };

/** The held-out test: runs once per training run, on the sample held back from training. */
export async function POST(req: NextRequest, context: Context) {
  try {
    if (!getModelLabConfig().enabled) return jsonError("MODEL_LAB_OFF", "The model lab is not switched on yet.", 503);
    const resolved = await resolveVoiceModelOwner(req);
    if (!resolved.ok) return resolved.response;
    const { id } = await context.params;
    const run = await getModelLabRunForOwner({ id, learnerProfileId: resolved.owner.learnerProfileId });
    if (!run) return jsonError("MODEL_LAB_RUN_NOT_FOUND", "That training run was not found.", 404);
    if (run.eval) return jsonOk({ run: toModelLabRunView(run) });
    if (run.status !== "ready" || !run.holdout) {
      return jsonError("MODEL_LAB_EVAL_UNAVAILABLE", "This run has no held-out sample to test.", 409);
    }
    try {
      const updated = await runModelLabEval({ run, context: modelLabCallContext(req) });
      return jsonOk({ run: toModelLabRunView(updated) });
    } catch (error) {
      const failure = modelLabErrorResponseFields(error);
      return jsonError(failure.code, "The held-out test did not run. Try again in a minute.", failure.status, {
        reason: failure.message,
      });
    }
  } catch (error) {
    return jsonError("MODEL_LAB_FAILED", "The held-out test did not run.", 500, {
      reason: error instanceof Error ? error.message.slice(0, 300) : "UNKNOWN",
    });
  }
}
