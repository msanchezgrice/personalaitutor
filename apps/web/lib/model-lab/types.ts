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
};

/** What the browser sees: never the checkpoint path. */
export type ModelLabRunView = Omit<ModelLabRun, "checkpointPath" | "learnerProfileId"> & { hasCheckpoint: boolean };

export type ModelLabCompare = {
  id: string;
  runId: string;
  prompt: string;
  baseOutput: string | null;
  tunedOutput: string | null;
  createdAt: string;
};

export function toModelLabRunView(run: ModelLabRun): ModelLabRunView {
  const view: Record<string, unknown> = { ...run, hasCheckpoint: Boolean(run.checkpointPath) };
  delete view.checkpointPath;
  delete view.learnerProfileId;
  return view as ModelLabRunView;
}
