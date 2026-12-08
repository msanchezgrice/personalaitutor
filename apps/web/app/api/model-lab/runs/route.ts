import { after, type NextRequest } from "next/server";
import { jsonError, jsonOk } from "@aitutor/shared";
import { z } from "zod";
import { readJsonBody, resolveOwnedVoiceModel, resolveVoiceModelOwner } from "@/lib/voice-model/access";
import { listVoiceModelSamples } from "@/lib/voice-model/store";
import { checkTrainingCaps, runsLeftThisMonth } from "@/lib/model-lab/caps";
import { getModelLabConfig } from "@/lib/model-lab/config";
import { canTrainOn } from "@/lib/model-lab/pairs";
import { modelLabCallContext } from "@/lib/model-lab/river";
import { createModelLabRun, failStaleModelLabRuns, listModelLabRunsForProfile } from "@/lib/model-lab/store";
import { recordModelLabFunnelEvent } from "@/lib/model-lab/funnel";
import { executeModelLabRun } from "@/lib/model-lab/train";
import { toModelLabRunView } from "@/lib/model-lab/types";

// Training runs inside after(): pairs, the River run and saving the result.
export const maxDuration = 300;

const startBodySchema = z.object({ voiceModelId: z.string().min(1).max(80) });

function labOff() {
  return jsonError("MODEL_LAB_OFF", "The model lab is not switched on yet.", 503);
}

/** The learner's lab runs (newest first) and how many training runs they have left. */
export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveVoiceModelOwner(req);
    if (!resolved.ok) return resolved.response;
    const config = getModelLabConfig();
    const runs = await failStaleModelLabRuns(await listModelLabRunsForProfile(resolved.owner.learnerProfileId));
    const runsLeft = await runsLeftThisMonth({ learnerProfileId: resolved.owner.learnerProfileId, config });
    return jsonOk({ enabled: config.enabled, runs: runs.map(toModelLabRunView), runsLeft });
  } catch (error) {
    return jsonError("MODEL_LAB_FAILED", "The lab could not load.", 500, {
      reason: error instanceof Error ? error.message.slice(0, 300) : "UNKNOWN",
    });
  }
}

/** Starts one training run on the samples of one of the learner's voice models. */
export async function POST(req: NextRequest) {
  try {
    const config = getModelLabConfig();
    if (!config.enabled) return labOff();
    const parsed = startBodySchema.safeParse(await readJsonBody(req));
    if (!parsed.success) return jsonError("INVALID_BODY", "Pick a voice model to train on.", 400);
    const access = await resolveOwnedVoiceModel(req, parsed.data.voiceModelId);
    if (!access.ok) return access.response;
    const { owner, model } = access;

    const samples = (await listVoiceModelSamples(model.id)).map((sample) => sample.content.trim()).filter(Boolean);
    if (!canTrainOn(samples.length)) {
      return jsonError("MODEL_LAB_TOO_FEW_SAMPLES", "Add at least 5 writing samples to this voice model first.", 409);
    }

    const recentRuns = await failStaleModelLabRuns(await listModelLabRunsForProfile(owner.learnerProfileId));
    const caps = await checkTrainingCaps({ learnerProfileId: owner.learnerProfileId, recentRuns, config });
    if (!caps.ok) return jsonError(caps.code, caps.message, 429, { runsLeft: caps.runsLeft });

    const run = await createModelLabRun({
      learnerProfileId: owner.learnerProfileId,
      voiceModelId: model.id,
      baseModel: config.baseModel,
      loraRank: config.loraRank,
      learningRate: config.learningRate,
      maxSteps: config.maxSteps,
    });
    const context = modelLabCallContext(req);
    after(async () => {
      await recordModelLabFunnelEvent({
        eventKey: "model_lab_run_started",
        learnerProfileId: owner.learnerProfileId,
        eventId: `${run.id}:started`,
        properties: { run_id: run.id, samples: samples.length, base_model: run.baseModel },
      });
      const finished = await executeModelLabRun({ run, model, samples, config, context });
      await recordModelLabFunnelEvent({
        eventKey: finished.status === "ready" ? "model_lab_run_completed" : "model_lab_run_failed",
        learnerProfileId: owner.learnerProfileId,
        eventId: `${run.id}:${finished.status === "ready" ? "completed" : "failed"}`,
        properties: {
          run_id: run.id,
          status: finished.status,
          error_code: finished.errorCode ?? null,
          steps: finished.steps ?? null,
          tokens_trained: finished.tokensTrained ?? null,
          examples: finished.exampleCount ?? null,
        },
      });
    });
    return jsonOk({ run: toModelLabRunView(run), runsLeft: Math.max(0, caps.runsLeft - 1) }, { status: 202 });
  } catch (error) {
    return jsonError("MODEL_LAB_FAILED", "The training run did not start.", 500, {
      reason: error instanceof Error ? error.message.slice(0, 300) : "UNKNOWN",
    });
  }
}
