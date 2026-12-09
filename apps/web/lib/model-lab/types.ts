/** Model lab shapes shared by the store, the routes and the dashboard. Pure. */

export type ModelLabRunStatus = "preparing" | "training" | "ready" | "failed";

/** One chat example: a request and the learner's own text as the answer. */
export type ModelLabPair = { task: string; text: string };

export type ModelLabEval = { task: string; real: string; base: string; tuned: string };

export type ModelLabRun = {
  id: string;
  learnerProfileId: string;
  voiceModelId: string;
  status: ModelLabRunStatus;
  baseModel: string;
  loraRank: number;
  learningRate: number;
  maxSteps: number;
  steps: number;
  exampleCount: number;
  systemPrompt: string | null;
  trainingPairs: ModelLabPair[];
  holdout: ModelLabPair | null;
  losses: Array<number | null>;
  tokensTrained: number;
  estCostUsd: number | null;
  checkpointPath: string | null;
  eval: ModelLabEval | null;
  errorCode: string | null;
  errorMessage: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Shown on the learner's public page since this time; null = not shown (the default). */
  publicAt: string | null;
  /** The public card also shows the held-out test answers (never the real held-out text). */
  publicShowEval: boolean;
};

/** Compares a learner can pin to one run's public card. */
export const MODEL_LAB_MAX_PINNED_COMPARES = 2;

/** What the browser sees: never the checkpoint path. */
export type ModelLabRunView = Omit<ModelLabRun, "checkpointPath" | "learnerProfileId"> & { hasCheckpoint: boolean };

export type ModelLabCompare = {
  id: string;
  runId: string;
  prompt: string;
  baseOutput: string | null;
  tunedOutput: string | null;
  createdAt: string;
  /** Pinned to the run's public card since this time; null = not pinned (the default). */
  pinnedAt: string | null;
};

/**
 * What a learner reads when a run fails. The stored error_message can carry
 * River's raw reply (account or billing state), which stays server-side.
 */
export function modelLabFailureMessage(code: string | null): string {
  switch (code) {
    case "RIVER_NO_CAPACITY":
      return "The training service is busy right now. Try again in a few minutes.";
    case "RIVER_TIMEOUT":
      return "The training service did not answer in time. Try again in a few minutes.";
    case "TIMED_OUT":
      return "The training run stopped without finishing.";
    case "MODEL_LAB_PAIRS_FAILED":
      return "The training examples could not be prepared from your samples. Try again, or add a few more samples.";
    default:
      return "Training is not available right now. Try again later.";
  }
}

export function toModelLabRunView(run: ModelLabRun): ModelLabRunView {
  const view: Record<string, unknown> = {
    ...run,
    hasCheckpoint: Boolean(run.checkpointPath),
    errorMessage: run.status === "failed" ? modelLabFailureMessage(run.errorCode) : null,
  };
  delete view.checkpointPath;
  delete view.learnerProfileId;
  return view as ModelLabRunView;
}
