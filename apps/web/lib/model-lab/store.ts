import "server-only";

import { randomUUID } from "node:crypto";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { MODEL_LAB_STALE_AFTER_MS } from "@/lib/model-lab/config";
import type {
  ModelLabCompare,
  ModelLabEval,
  ModelLabPair,
  ModelLabRun,
  ModelLabRunStatus,
} from "@/lib/model-lab/types";

/**
 * Model lab persistence. Dual mode like `lib/voice-model/store.ts`: memory for
 * tests and local dev, Supabase (service role) otherwise. Tables come from
 * migration 20261208150000_add_model_lab.sql.
 */

type PersistenceMode = "memory" | "supabase";

function mode(): PersistenceMode {
  const explicit = process.env.PERSISTENCE_MODE?.toLowerCase();
  if (explicit === "supabase" || explicit === "memory") return explicit;
  if (explicit) throw new Error("PERSISTENCE_MODE_INVALID");
  const hasSupabaseCreds = Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY),
  );
  if (hasSupabaseCreds) return "supabase";
  throw new Error("PERSISTENCE_MODE_REQUIRED");
}

const nowIso = () => new Date().toISOString();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (value: string) => UUID.test(value);

const memoryRuns = new Map<string, ModelLabRun>();
const memoryCompares: Array<ModelLabCompare & { learnerProfileId: string }> = [];

export function resetModelLabStateForTests(): void {
  memoryRuns.clear();
  memoryCompares.length = 0;
}

const copyRun = (run: ModelLabRun): ModelLabRun => JSON.parse(JSON.stringify(run)) as ModelLabRun;

// --- rows ------------------------------------------------------------------

const RUN_FIELDS =
  "id, learner_profile_id, voice_model_id, status, base_model, lora_rank, learning_rate, max_steps, steps, example_count, system_prompt, training_pairs, holdout, losses, tokens_trained, est_cost_usd, checkpoint_path, eval, error_code, error_message, started_at, finished_at, created_at, updated_at";

type RunRow = {
  id: string;
  learner_profile_id: string;
  voice_model_id: string;
  status: ModelLabRunStatus;
  base_model: string;
  lora_rank: number;
  learning_rate: number;
  max_steps: number;
  steps: number;
  example_count: number;
  system_prompt: string | null;
  training_pairs: ModelLabPair[] | null;
  holdout: ModelLabPair | null;
  losses: Array<number | null> | null;
  tokens_trained: number;
  est_cost_usd: number | string | null;
  checkpoint_path: string | null;
  eval: ModelLabEval | null;
  error_code: string | null;
  error_message: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
};

function runFromRow(row: RunRow): ModelLabRun {
  return {
    id: row.id,
    learnerProfileId: row.learner_profile_id,
    voiceModelId: row.voice_model_id,
    status: row.status,
    baseModel: row.base_model,
    loraRank: row.lora_rank,
    learningRate: Number(row.learning_rate),
    maxSteps: row.max_steps,
    steps: row.steps,
    exampleCount: row.example_count,
    systemPrompt: row.system_prompt,
    trainingPairs: Array.isArray(row.training_pairs) ? row.training_pairs : [],
    holdout: row.holdout ?? null,
    losses: Array.isArray(row.losses) ? row.losses : [],
    tokensTrained: row.tokens_trained ?? 0,
    estCostUsd: row.est_cost_usd === null || row.est_cost_usd === undefined ? null : Number(row.est_cost_usd),
    checkpointPath: row.checkpoint_path,
    eval: row.eval ?? null,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export type ModelLabRunPatch = Partial<
  Pick<
    ModelLabRun,
    | "status"
    | "steps"
    | "exampleCount"
    | "systemPrompt"
    | "trainingPairs"
    | "holdout"
    | "losses"
    | "tokensTrained"
    | "estCostUsd"
    | "checkpointPath"
    | "eval"
    | "errorCode"
    | "errorMessage"
    | "startedAt"
    | "finishedAt"
  >
>;

const PATCH_COLUMNS: Record<keyof ModelLabRunPatch, string> = {
  status: "status",
  steps: "steps",
  exampleCount: "example_count",
  systemPrompt: "system_prompt",
  trainingPairs: "training_pairs",
  holdout: "holdout",
  losses: "losses",
  tokensTrained: "tokens_trained",
  estCostUsd: "est_cost_usd",
  checkpointPath: "checkpoint_path",
  eval: "eval",
  errorCode: "error_code",
  errorMessage: "error_message",
  startedAt: "started_at",
  finishedAt: "finished_at",
};

// --- runs ------------------------------------------------------------------

export async function createModelLabRun(input: {
  learnerProfileId: string;
  voiceModelId: string;
  baseModel: string;
  loraRank: number;
  learningRate: number;
  maxSteps: number;
}): Promise<ModelLabRun> {
  const now = nowIso();
  const run: ModelLabRun = {
    id: randomUUID(),
    learnerProfileId: input.learnerProfileId,
    voiceModelId: input.voiceModelId,
    status: "preparing",
    baseModel: input.baseModel,
    loraRank: input.loraRank,
    learningRate: input.learningRate,
    maxSteps: input.maxSteps,
    steps: 0,
    exampleCount: 0,
    systemPrompt: null,
    trainingPairs: [],
    holdout: null,
    losses: [],
    tokensTrained: 0,
    estCostUsd: null,
    checkpointPath: null,
    eval: null,
    errorCode: null,
    errorMessage: null,
    startedAt: now,
    finishedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  if (mode() === "memory") {
    memoryRuns.set(run.id, copyRun(run));
    return copyRun(run);
  }
  const { data, error } = await getSupabaseAdminClient()
    .from("model_lab_runs")
    .insert({
      id: run.id,
      learner_profile_id: run.learnerProfileId,
      voice_model_id: run.voiceModelId,
      status: run.status,
      base_model: run.baseModel,
      lora_rank: run.loraRank,
      learning_rate: run.learningRate,
      max_steps: run.maxSteps,
      started_at: run.startedAt,
      created_at: run.createdAt,
      updated_at: run.updatedAt,
    })
    .select(RUN_FIELDS)
    .single();
  if (error) throw new Error(`MODEL_LAB_RUN_CREATE_FAILED:${error.message}`);
  return runFromRow(data as RunRow);
}

export async function updateModelLabRun(id: string, patch: ModelLabRunPatch): Promise<ModelLabRun> {
  const updatedAt = nowIso();
  if (mode() === "memory") {
    const existing = memoryRuns.get(id);
    if (!existing) throw new Error("MODEL_LAB_RUN_NOT_FOUND");
    const next = { ...existing, ...JSON.parse(JSON.stringify(patch)), updatedAt } as ModelLabRun;
    memoryRuns.set(id, next);
    return copyRun(next);
  }
  const row: Record<string, unknown> = { updated_at: updatedAt };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    row[PATCH_COLUMNS[key as keyof ModelLabRunPatch]] = value;
  }
  const { data, error } = await getSupabaseAdminClient()
    .from("model_lab_runs")
    .update(row)
    .eq("id", id)
    .select(RUN_FIELDS)
    .single();
  if (error) throw new Error(`MODEL_LAB_RUN_UPDATE_FAILED:${error.message}`);
  return runFromRow(data as RunRow);
}

export async function getModelLabRunForOwner(input: { id: string; learnerProfileId: string }): Promise<ModelLabRun | null> {
  if (mode() === "memory") {
    const run = memoryRuns.get(input.id);
    return run && run.learnerProfileId === input.learnerProfileId ? copyRun(run) : null;
  }
  if (!isUuid(input.id)) return null;
  const { data, error } = await getSupabaseAdminClient()
    .from("model_lab_runs")
    .select(RUN_FIELDS)
    .eq("id", input.id)
    .eq("learner_profile_id", input.learnerProfileId)
    .maybeSingle();
  if (error) throw new Error(`MODEL_LAB_RUN_GET_FAILED:${error.message}`);
  return data ? runFromRow(data as RunRow) : null;
}

export async function listModelLabRunsForProfile(learnerProfileId: string, limit = 20): Promise<ModelLabRun[]> {
  if (mode() === "memory") {
    return [...memoryRuns.values()]
      .filter((run) => run.learnerProfileId === learnerProfileId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map(copyRun);
  }
  const { data, error } = await getSupabaseAdminClient()
    .from("model_lab_runs")
    .select(RUN_FIELDS)
    .eq("learner_profile_id", learnerProfileId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`MODEL_LAB_RUNS_LIST_FAILED:${error.message}`);
  return ((data ?? []) as RunRow[]).map(runFromRow);
}

/**
 * Runs that count toward a monthly cap since `sinceIso`: everything except
 * runs that failed before any token was trained (those cost nothing).
 */
export async function countCountedModelLabRuns(input: { sinceIso: string; learnerProfileId?: string }): Promise<number> {
  if (mode() === "memory") {
    return [...memoryRuns.values()].filter(
      (run) =>
        run.createdAt >= input.sinceIso &&
        (input.learnerProfileId === undefined || run.learnerProfileId === input.learnerProfileId) &&
        !(run.status === "failed" && run.tokensTrained === 0),
    ).length;
  }
  let query = getSupabaseAdminClient()
    .from("model_lab_runs")
    .select("id", { count: "exact", head: true })
    .gte("created_at", input.sinceIso)
    .or("status.neq.failed,tokens_trained.gt.0");
  if (input.learnerProfileId) query = query.eq("learner_profile_id", input.learnerProfileId);
  const { count, error } = await query;
  if (error) throw new Error(`MODEL_LAB_RUNS_COUNT_FAILED:${error.message}`);
  return count ?? 0;
}

/** True when a run is still preparing or training. */
export function isModelLabRunActive(run: Pick<ModelLabRun, "status">): boolean {
  return run.status === "preparing" || run.status === "training";
}

/** A run left preparing/training past the limit died with its function: mark it failed. */
export function isModelLabRunStale(run: Pick<ModelLabRun, "status" | "updatedAt">, nowMs = Date.now()): boolean {
  return isModelLabRunActive(run) && nowMs - Date.parse(run.updatedAt) > MODEL_LAB_STALE_AFTER_MS;
}

export async function failStaleModelLabRuns(runs: ModelLabRun[]): Promise<ModelLabRun[]> {
  return Promise.all(
    runs.map((run) =>
      isModelLabRunStale(run)
        ? updateModelLabRun(run.id, {
            status: "failed",
            errorCode: "TIMED_OUT",
            errorMessage: "The training run stopped without finishing.",
            finishedAt: nowIso(),
          })
        : Promise.resolve(run),
    ),
  );
}

// --- compares --------------------------------------------------------------

export async function recordModelLabCompare(input: {
  runId: string;
  learnerProfileId: string;
  prompt: string;
  baseOutput: string | null;
  tunedOutput: string | null;
}): Promise<ModelLabCompare> {
  const compare: ModelLabCompare = {
    id: randomUUID(),
    runId: input.runId,
    prompt: input.prompt,
    baseOutput: input.baseOutput,
    tunedOutput: input.tunedOutput,
    createdAt: nowIso(),
  };
  if (mode() === "memory") {
    memoryCompares.push({ ...compare, learnerProfileId: input.learnerProfileId });
    return { ...compare };
  }
  const { error } = await getSupabaseAdminClient().from("model_lab_compares").insert({
    id: compare.id,
    run_id: compare.runId,
    learner_profile_id: input.learnerProfileId,
    prompt: compare.prompt,
    base_output: compare.baseOutput,
    tuned_output: compare.tunedOutput,
    created_at: compare.createdAt,
  });
  if (error) throw new Error(`MODEL_LAB_COMPARE_RECORD_FAILED:${error.message}`);
  return compare;
}

export async function countModelLabComparesSince(input: { learnerProfileId: string; sinceIso: string }): Promise<number> {
  if (mode() === "memory") {
    return memoryCompares.filter((c) => c.learnerProfileId === input.learnerProfileId && c.createdAt >= input.sinceIso)
      .length;
  }
  const { count, error } = await getSupabaseAdminClient()
    .from("model_lab_compares")
    .select("id", { count: "exact", head: true })
    .eq("learner_profile_id", input.learnerProfileId)
    .gte("created_at", input.sinceIso);
  if (error) throw new Error(`MODEL_LAB_COMPARES_COUNT_FAILED:${error.message}`);
  return count ?? 0;
}

export async function listModelLabCompares(input: { runId: string; learnerProfileId: string; limit?: number }): Promise<ModelLabCompare[]> {
  const limit = input.limit ?? 10;
  if (mode() === "memory") {
    return memoryCompares
      .filter((c) => c.runId === input.runId && c.learnerProfileId === input.learnerProfileId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((c) => ({
        id: c.id,
        runId: c.runId,
        prompt: c.prompt,
        baseOutput: c.baseOutput,
        tunedOutput: c.tunedOutput,
        createdAt: c.createdAt,
      }));
  }
  const { data, error } = await getSupabaseAdminClient()
    .from("model_lab_compares")
    .select("id, run_id, prompt, base_output, tuned_output, created_at")
    .eq("run_id", input.runId)
    .eq("learner_profile_id", input.learnerProfileId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`MODEL_LAB_COMPARES_LIST_FAILED:${error.message}`);
  return ((data ?? []) as Array<{
    id: string;
    run_id: string;
    prompt: string;
    base_output: string | null;
    tuned_output: string | null;
    created_at: string;
  }>).map((row) => ({
    id: row.id,
    runId: row.run_id,
    prompt: row.prompt,
    baseOutput: row.base_output,
    tunedOutput: row.tuned_output,
    createdAt: row.created_at,
  }));
}
