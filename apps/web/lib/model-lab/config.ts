/**
 * Model lab settings (Proof Studio). Pure: reads env only, safe in tests.
 *
 * The lab is switched on by RIVER_API_KEY alone. Every other setting has a
 * default; the caps bound what one learner, and the whole app, can spend on
 * River training each month.
 */

export const MODEL_LAB_DEFAULT_BASE_MODEL = "Qwen/Qwen3.5-9B";

/** Fewer samples than this cannot be trained on (same floor as the voice model). */
export const MODEL_LAB_MIN_EXAMPLES = 5;
/** From this many samples on, one is held back for the held-out test. */
export const MODEL_LAB_HOLDOUT_FROM = 6;
/** A run still preparing or training after this long is marked failed. */
export const MODEL_LAB_STALE_AFTER_MS = 12 * 60 * 1000;
export const MODEL_LAB_COMPARE_PROMPT_MAX = 400;

export type ModelLabConfig = {
  enabled: boolean;
  baseModel: string;
  loraRank: number;
  learningRate: number;
  maxSteps: number;
  maxTrainTokens: number;
  maxExampleTokens: number;
  runsPerMonth: number;
  globalRunsPerMonth: number;
  comparesPerDay: number;
  /** USD per million trained tokens, only when set; the lab shows no cost estimate otherwise. */
  usdPerMillionTokens: number | null;
};

function intEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function floatEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number.parseFloat(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function modelLabEnabled(): boolean {
  return Boolean(process.env.RIVER_API_KEY?.trim());
}

export function getModelLabConfig(): ModelLabConfig {
  const price = process.env.MODEL_LAB_TRAIN_USD_PER_MTOK?.trim();
  const usd = price ? Number.parseFloat(price) : Number.NaN;
  return {
    enabled: modelLabEnabled(),
    baseModel: process.env.MODEL_LAB_BASE_MODEL?.trim() || MODEL_LAB_DEFAULT_BASE_MODEL,
    loraRank: intEnv("MODEL_LAB_LORA_RANK", 16, 4, 64),
    learningRate: floatEnv("MODEL_LAB_LEARNING_RATE", 2e-4, 1e-6, 1e-2),
    maxSteps: intEnv("MODEL_LAB_MAX_STEPS", 8, 1, 20),
    maxTrainTokens: intEnv("MODEL_LAB_MAX_TRAIN_TOKENS", 400_000, 10_000, 5_000_000),
    maxExampleTokens: intEnv("MODEL_LAB_MAX_EXAMPLE_TOKENS", 1536, 256, 4096),
    runsPerMonth: intEnv("MODEL_LAB_RUNS_PER_MONTH", 3, 0, 100),
    globalRunsPerMonth: intEnv("MODEL_LAB_GLOBAL_RUNS_PER_MONTH", 30, 0, 10_000),
    comparesPerDay: intEnv("MODEL_LAB_COMPARES_PER_DAY", 25, 0, 1000),
    usdPerMillionTokens: Number.isFinite(usd) && usd >= 0 ? usd : null,
  };
}

export function estimateTrainingCostUsd(tokens: number, usdPerMillionTokens: number | null): number | null {
  if (usdPerMillionTokens === null || tokens <= 0) return null;
  return Math.round((tokens / 1_000_000) * usdPerMillionTokens * 10_000) / 10_000;
}
