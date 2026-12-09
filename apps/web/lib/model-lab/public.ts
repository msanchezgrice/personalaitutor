import { MODEL_LAB_MAX_PINNED_COMPARES, type ModelLabCompare, type ModelLabRun } from "@/lib/model-lab/types";

/**
 * The Model Lab card on a learner's public page (/u/{handle}). Pure: built
 * only from stored run data, and only from what the learner opted in to.
 *
 * Never on the card: the river:// checkpoint path, the training pairs, the
 * learner's samples (the real held-out text included), the system prompt,
 * cost, or any compare the learner did not pin.
 */

export type ModelLabLossSummary = { first: number; final: number; fell: boolean };

export type ModelLabPublicCard = {
  runId: string;
  baseModel: string;
  loraRank: number;
  /** The voice model's "what the samples are", e.g. "product briefs"; null when unknown. */
  sampleType: string | null;
  /** Examples the adapter was trained on (the held-out sample is not counted). */
  trainingExamples: number;
  /** One more sample was held back from training for the held-out test. */
  heldOutSample: boolean;
  steps: number;
  losses: number[];
  loss: ModelLabLossSummary | null;
  /** Only when the learner opted in: the request and both answers, never the real held-out text. */
  heldOutTest: { task: string; base: string; tuned: string } | null;
  compares: Array<{ id: string; prompt: string; base: string; tuned: string }>;
  trainedAt: string | null;
};

/** First and last reported loss. Steps with no reported loss are skipped, never filled in. */
export function modelLabLossSummary(losses: Array<number | null>): ModelLabLossSummary | null {
  const numbers = losses.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  if (numbers.length === 0) return null;
  const first = numbers[0]!;
  const final = numbers[numbers.length - 1]!;
  return { first, final, fell: final < first };
}

/** A loss value rounded to three significant figures for reading ("2.35", "0.0457"). */
export function formatModelLabLoss(value: number): string {
  if (!Number.isFinite(value)) return String(value);
  return String(Number(value.toPrecision(3)));
}

/**
 * The public card for one run, or null when the run is not finished or the
 * learner has not chosen to show it.
 */
export function toModelLabPublicCard(input: {
  run: ModelLabRun;
  sampleType: string | null;
  pinnedCompares: ModelLabCompare[];
}): ModelLabPublicCard | null {
  const { run } = input;
  if (run.status !== "ready" || !run.publicAt) return null;
  const evalShown = run.publicShowEval && run.eval && run.eval.base.trim() && run.eval.tuned.trim() ? run.eval : null;
  const sampleType = input.sampleType?.trim().replace(/\s+/g, " ").slice(0, 60) || null;
  return {
    runId: run.id,
    baseModel: run.baseModel,
    loraRank: run.loraRank,
    sampleType,
    trainingExamples: run.exampleCount,
    heldOutSample: run.holdout !== null,
    steps: run.steps,
    losses: run.losses.filter((value): value is number => typeof value === "number" && Number.isFinite(value)),
    loss: modelLabLossSummary(run.losses),
    heldOutTest: evalShown ? { task: evalShown.task, base: evalShown.base, tuned: evalShown.tuned } : null,
    compares: input.pinnedCompares
      .filter((compare) => compare.runId === run.id && compare.pinnedAt && compare.baseOutput && compare.tunedOutput)
      .slice(0, MODEL_LAB_MAX_PINNED_COMPARES)
      .map((compare) => ({
        id: compare.id,
        prompt: compare.prompt,
        base: compare.baseOutput ?? "",
        tuned: compare.tunedOutput ?? "",
      })),
    trainedAt: run.finishedAt,
  };
}
