import "server-only";

import type { ModelLabConfig } from "@/lib/model-lab/config";
import { countCountedModelLabRuns, countModelLabComparesSince, isModelLabRunActive } from "@/lib/model-lab/store";
import type { ModelLabRun } from "@/lib/model-lab/types";

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_MS = 30 * DAY_MS;

export type CapCheck = { ok: true } | { ok: false; code: string; message: string };

/** Training caps: one active run per learner, runs per learner and in total per 30 days. */
export async function checkTrainingCaps(input: {
  learnerProfileId: string;
  recentRuns: ModelLabRun[];
  config: ModelLabConfig;
  nowMs?: number;
}): Promise<CapCheck & { runsLeft: number }> {
  const sinceIso = new Date((input.nowMs ?? Date.now()) - MONTH_MS).toISOString();
  const used = await countCountedModelLabRuns({ sinceIso, learnerProfileId: input.learnerProfileId });
  const runsLeft = Math.max(0, input.config.runsPerMonth - used);
  if (input.recentRuns.some(isModelLabRunActive)) {
    return { ok: false, code: "MODEL_LAB_RUN_ACTIVE", message: "A training run is already going. Wait for it to finish.", runsLeft };
  }
  if (runsLeft <= 0) {
    return {
      ok: false,
      code: "MODEL_LAB_MONTHLY_CAP",
      message: `You have used your ${input.config.runsPerMonth} training runs for the last 30 days.`,
      runsLeft,
    };
  }
  const total = await countCountedModelLabRuns({ sinceIso });
  if (total >= input.config.globalRunsPerMonth) {
    return { ok: false, code: "MODEL_LAB_BUSY", message: "The lab has reached its training limit for now. Try again later.", runsLeft };
  }
  return { ok: true, runsLeft };
}

export async function runsLeftThisMonth(input: { learnerProfileId: string; config: ModelLabConfig }): Promise<number> {
  const sinceIso = new Date(Date.now() - MONTH_MS).toISOString();
  const used = await countCountedModelLabRuns({ sinceIso, learnerProfileId: input.learnerProfileId });
  return Math.max(0, input.config.runsPerMonth - used);
}

export async function checkCompareCap(input: { learnerProfileId: string; config: ModelLabConfig }): Promise<CapCheck> {
  const since = new Date(Date.now() - DAY_MS).toISOString();
  const used = await countModelLabComparesSince({ learnerProfileId: input.learnerProfileId, sinceIso: since });
  if (used >= input.config.comparesPerDay) {
    return { ok: false, code: "MODEL_LAB_COMPARE_CAP", message: `You have run ${input.config.comparesPerDay} comparisons today. Try again tomorrow.` };
  }
  return { ok: true };
}
