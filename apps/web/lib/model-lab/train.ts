import "server-only";

import type { VoiceModel } from "@aitutor/shared";
import { callOpenAiResponses } from "@/lib/openai-responses";
import { estimateTrainingCostUsd, type ModelLabConfig } from "@/lib/model-lab/config";
import { buildModelLabSystemPrompt, buildTrainingPairs, splitHoldout } from "@/lib/model-lab/pairs";
import { ModelLabRiverError, riverSample, riverTrain, type ModelLabCallContext } from "@/lib/model-lab/river";
import { updateModelLabRun } from "@/lib/model-lab/store";
import { modelLabFailureMessage, type ModelLabRun } from "@/lib/model-lab/types";

/** Seconds the Python call may spend training. With the pairs call first, the whole job stays inside the 300 s route limit. */
export const MODEL_LAB_TRAIN_DEADLINE_SECONDS = 200;

function failure(error: unknown): { code: string; message: string } {
  if (error instanceof ModelLabRiverError) {
    return { code: error.code, message: error.message.slice(error.code.length + 1, error.code.length + 301) };
  }
  const reason = error instanceof Error ? error.message : String(error);
  if (reason.startsWith("OPENAI_API_KEY_MISSING")) return { code: "OPENAI_CONFIG_MISSING", message: "OpenAI is not configured." };
  if (reason.startsWith("MODEL_LAB_PAIRS_INVALID")) {
    return { code: "MODEL_LAB_PAIRS_FAILED", message: "The training examples could not be prepared." };
  }
  return { code: "MODEL_LAB_FAILED", message: reason.slice(0, 300) };
}

/**
 * Runs one training job end to end: training pairs, the River run, and the
 * saved result. Called inside `after()`; never throws (the run row carries
 * any failure).
 */
export async function executeModelLabRun(input: {
  run: ModelLabRun;
  model: Pick<VoiceModel, "purpose" | "sampleType">;
  samples: string[];
  config: ModelLabConfig;
  context: ModelLabCallContext;
  /**
   * The request's deadline (epoch ms; see aiDeadlineFor). The pairs step must
   * finish in time to leave River its MODEL_LAB_TRAIN_DEADLINE_SECONDS.
   */
  deadlineAt?: number;
}): Promise<ModelLabRun> {
  const { run, config } = input;
  const pairsDeadlineAt = input.deadlineAt === undefined ? undefined : input.deadlineAt - MODEL_LAB_TRAIN_DEADLINE_SECONDS * 1000;
  try {
    const system = buildModelLabSystemPrompt(input.model);
    const pairs = await buildTrainingPairs({
      purpose: input.model.purpose,
      sampleType: input.model.sampleType,
      samples: input.samples,
      callModel: (prompt) =>
        callOpenAiResponses({
          prompt,
          tier: "background",
          feature: "model-lab-pairs",
          temperature: 0.3,
          textFormat: { type: "json_object" },
          maxOutputTokens: 4000,
          timeoutMs: 60_000,
          deadlineAt: pairsDeadlineAt,
        }),
    });
    const { train, holdout } = splitHoldout(pairs);
    await updateModelLabRun(run.id, {
      status: "training",
      systemPrompt: system,
      trainingPairs: train,
      holdout,
      exampleCount: train.length,
    });

    const result = await riverTrain(input.context, {
      runId: run.id.replace(/-/g, "").slice(0, 16),
      baseModel: run.baseModel,
      system,
      pairs: train,
      rank: run.loraRank,
      learningRate: run.learningRate,
      maxSteps: run.maxSteps,
      maxTrainTokens: config.maxTrainTokens,
      maxExampleTokens: config.maxExampleTokens,
      deadlineSeconds: MODEL_LAB_TRAIN_DEADLINE_SECONDS,
    });

    return await updateModelLabRun(run.id, {
      status: "ready",
      checkpointPath: result.checkpoint_path,
      losses: result.losses,
      steps: result.steps,
      exampleCount: result.examples,
      tokensTrained: result.tokens_trained,
      estCostUsd: estimateTrainingCostUsd(result.tokens_trained, config.usdPerMillionTokens),
      finishedAt: new Date().toISOString(),
    });
  } catch (error) {
    const { code, message } = failure(error);
    console.error("[model-lab] training run failed", { runId: run.id, code, message });
    try {
      return await updateModelLabRun(run.id, {
        status: "failed",
        errorCode: code,
        errorMessage: message,
        finishedAt: new Date().toISOString(),
      });
    } catch {
      return { ...run, status: "failed", errorCode: code, errorMessage: message };
    }
  }
}

/** Runs the held-out test: the real held-back text against base and tuned answers. */
export async function runModelLabEval(input: { run: ModelLabRun; context: ModelLabCallContext }): Promise<ModelLabRun> {
  const { run } = input;
  if (!run.holdout || !run.checkpointPath || !run.systemPrompt) throw new Error("MODEL_LAB_EVAL_UNAVAILABLE");
  const result = await riverSample(input.context, {
    baseModel: run.baseModel,
    system: run.systemPrompt,
    task: run.holdout.task,
    checkpointPath: run.checkpointPath,
    includeBase: true,
    timeoutSeconds: 240,
  });
  if (!result.base || !result.tuned) throw new ModelLabRiverError("RIVER_CHAT_EMPTY", "River returned an empty answer.", 502);
  return updateModelLabRun(run.id, {
    eval: { task: run.holdout.task, real: run.holdout.text, base: result.base, tuned: result.tuned },
  });
}

/** Error body for the compare and eval routes: a learner-safe message; River's raw reply is only logged. */
export function modelLabErrorResponseFields(error: unknown): { code: string; message: string; status: number } {
  const { code, message } = failure(error);
  console.error("[model-lab] request failed", { code, message });
  const publicCode = code === "RIVER_NO_CAPACITY" || code === "RIVER_TIMEOUT" ? code : "MODEL_LAB_UNAVAILABLE";
  const status =
    error instanceof ModelLabRiverError && error.status >= 400 && error.status < 600 && error.status !== 402 ? error.status : 503;
  return { code: publicCode, message: modelLabFailureMessage(code), status };
}
