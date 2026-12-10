import "server-only";

import { cache } from "react";
import { randomUUID } from "node:crypto";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { MODEL_LAB_STALE_AFTER_MS } from "@/lib/model-lab/config";
import {
  MODEL_LAB_MAX_PINNED_COMPARES,
  type ModelLabCompare,
  type ModelLabEval,
  type ModelLabPair,
  type ModelLabRun,
  type ModelLabRunStatus,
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
  publicColumnsAvailable = true;
}

const copyRun = (run: ModelLabRun): ModelLabRun => JSON.parse(JSON.stringify(run)) as ModelLabRun;

// --- rows ------------------------------------------------------------------

const RUN_FIELDS =
  "id, learner_profile_id, voice_model_id, status, base_model, lora_rank, learning_rate, max_steps, steps, example_count, system_prompt, training_pairs, holdout, losses, tokens_trained, est_cost_usd, checkpoint_path, eval, error_code, error_message, started_at, finished_at, created_at, updated_at";

/**
 * Public-card columns (migration 20261209120000_add_model_lab_public_card.sql).
 * Read with a fallback: while the migration is not applied, every select
 * retries without them, so runs read as not shown and compares as not pinned.
 */
const RUN_PUBLIC_FIELDS = "public_at, public_show_eval";
const COMPARE_FIELDS = "id, run_id, prompt, base_output, tuned_output, created_at";
const COMPARE_PUBLIC_FIELDS = "pinned_at";

let publicColumnsAvailable = true;

type DbError = { code?: string | null; message?: string | null } | null;

/** True when Postgres/PostgREST says one of the public-card columns does not exist. */
export function isMissingPublicColumnError(error: DbError): boolean {
  if (!error) return false;
  const message = (error.message ?? "").toLowerCase();
  const namesColumn = /public_at|public_show_eval|pinned_at/.test(message);
  if (error.code === "42703" || error.code === "PGRST204") return true;
  return namesColumn && /does not exist|schema cache|could not find/.test(message);
}

function runFields(): string {
  return publicColumnsAvailable ? `${RUN_FIELDS}, ${RUN_PUBLIC_FIELDS}` : RUN_FIELDS;
}

function compareFields(): string {
  return publicColumnsAvailable ? `${COMPARE_FIELDS}, ${COMPARE_PUBLIC_FIELDS}` : COMPARE_FIELDS;
}

/**
 * Runs one PostgREST request with the public-card columns, and once more
 * without them if they are missing. A failed request is one SQL statement, so
 * nothing was written by the first try.
 */
async function withPublicFallback<T extends { error: DbError }>(exec: (withPublic: boolean) => PromiseLike<T>): Promise<T> {
  const first = await exec(publicColumnsAvailable);
  if (first.error && publicColumnsAvailable && isMissingPublicColumnError(first.error)) {
    publicColumnsAvailable = false;
    console.warn("[model-lab] public card columns missing; runs read as not shown until the migration is applied");
    return exec(false);
  }
  return first;
}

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
  public_at?: string | null;
  public_show_eval?: boolean | null;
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
    publicAt: row.public_at ?? null,
    publicShowEval: row.public_show_eval === true,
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
    publicAt: null,
    publicShowEval: false,
  };
  if (mode() === "memory") {
    memoryRuns.set(run.id, copyRun(run));
    return copyRun(run);
  }
  const { data, error } = await withPublicFallback(() => getSupabaseAdminClient()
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
    .select(runFields())
    .single());
  if (error) throw new Error(`MODEL_LAB_RUN_CREATE_FAILED:${error.message}`);
  return runFromRow(data as unknown as RunRow);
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
  const { data, error } = await withPublicFallback(() =>
    getSupabaseAdminClient().from("model_lab_runs").update(row).eq("id", id).select(runFields()).single(),
  );
  if (error) throw new Error(`MODEL_LAB_RUN_UPDATE_FAILED:${error.message}`);
  return runFromRow(data as unknown as RunRow);
}

export async function getModelLabRunForOwner(input: { id: string; learnerProfileId: string }): Promise<ModelLabRun | null> {
  if (mode() === "memory") {
    const run = memoryRuns.get(input.id);
    return run && run.learnerProfileId === input.learnerProfileId ? copyRun(run) : null;
  }
  if (!isUuid(input.id)) return null;
  const { data, error } = await withPublicFallback(() =>
    getSupabaseAdminClient()
      .from("model_lab_runs")
      .select(runFields())
      .eq("id", input.id)
      .eq("learner_profile_id", input.learnerProfileId)
      .maybeSingle(),
  );
  if (error) throw new Error(`MODEL_LAB_RUN_GET_FAILED:${error.message}`);
  return data ? runFromRow(data as unknown as RunRow) : null;
}

const listModelLabRunsForProfileCached = cache(async (learnerProfileId: string, limit: number): Promise<ModelLabRun[]> => {
  if (mode() === "memory") {
    return [...memoryRuns.values()]
      .filter((run) => run.learnerProfileId === learnerProfileId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map(copyRun);
  }
  const { data, error } = await withPublicFallback(() =>
    getSupabaseAdminClient()
      .from("model_lab_runs")
      .select(runFields())
      .eq("learner_profile_id", learnerProfileId)
      .order("created_at", { ascending: false })
      .limit(limit),
  );
  if (error) throw new Error(`MODEL_LAB_RUNS_LIST_FAILED:${error.message}`);
  return ((data ?? []) as unknown as RunRow[]).map(runFromRow);
});

export async function listModelLabRunsForProfile(learnerProfileId: string, limit = 20): Promise<ModelLabRun[]> {
  return listModelLabRunsForProfileCached(learnerProfileId, limit);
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
    pinnedAt: null,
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

const countModelLabComparesSinceCached = cache(async (learnerProfileId: string, sinceIso: string): Promise<number> => {
  if (mode() === "memory") {
    return memoryCompares.filter((c) => c.learnerProfileId === learnerProfileId && c.createdAt >= sinceIso)
      .length;
  }
  const { count, error } = await getSupabaseAdminClient()
    .from("model_lab_compares")
    .select("id", { count: "exact", head: true })
    .eq("learner_profile_id", learnerProfileId)
    .gte("created_at", sinceIso);
  if (error) throw new Error(`MODEL_LAB_COMPARES_COUNT_FAILED:${error.message}`);
  return count ?? 0;
});

export async function countModelLabComparesSince(input: { learnerProfileId: string; sinceIso: string }): Promise<number> {
  return countModelLabComparesSinceCached(input.learnerProfileId, input.sinceIso);
}

type CompareRow = {
  id: string;
  run_id: string;
  prompt: string;
  base_output: string | null;
  tuned_output: string | null;
  created_at: string;
  pinned_at?: string | null;
};

function compareFromRow(row: CompareRow): ModelLabCompare {
  return {
    id: row.id,
    runId: row.run_id,
    prompt: row.prompt,
    baseOutput: row.base_output,
    tunedOutput: row.tuned_output,
    createdAt: row.created_at,
    pinnedAt: row.pinned_at ?? null,
  };
}

function copyCompare(c: ModelLabCompare): ModelLabCompare {
  return {
    id: c.id,
    runId: c.runId,
    prompt: c.prompt,
    baseOutput: c.baseOutput,
    tunedOutput: c.tunedOutput,
    createdAt: c.createdAt,
    pinnedAt: c.pinnedAt,
  };
}

export async function listModelLabCompares(input: { runId: string; learnerProfileId: string; limit?: number }): Promise<ModelLabCompare[]> {
  const limit = input.limit ?? 10;
  if (mode() === "memory") {
    return memoryCompares
      .filter((c) => c.runId === input.runId && c.learnerProfileId === input.learnerProfileId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map(copyCompare);
  }
  if (!isUuid(input.runId)) return [];
  const { data, error } = await withPublicFallback(() =>
    getSupabaseAdminClient()
      .from("model_lab_compares")
      .select(compareFields())
      .eq("run_id", input.runId)
      .eq("learner_profile_id", input.learnerProfileId)
      .order("created_at", { ascending: false })
      .limit(limit),
  );
  if (error) throw new Error(`MODEL_LAB_COMPARES_LIST_FAILED:${error.message}`);
  return ((data ?? []) as unknown as CompareRow[]).map(compareFromRow);
}

// --- public card -------------------------------------------------------------

/**
 * Saves what one finished run shows on the learner's public page. All opt-in:
 * `shown` false hides the run; `showEval` adds the held-out test answers;
 * `pinnedCompareIds` (at most MODEL_LAB_MAX_PINNED_COMPARES, only this run's
 * own compares) are the compares shown with it. The caller checks ownership
 * and that the run is ready. Throws MODEL_LAB_PUBLIC_UNAVAILABLE while the
 * public-card migration is not applied.
 */
export async function setModelLabRunPublic(input: {
  run: ModelLabRun;
  learnerProfileId: string;
  shown: boolean;
  showEval: boolean;
  pinnedCompareIds: string[];
}): Promise<{ run: ModelLabRun; compares: ModelLabCompare[] }> {
  const now = nowIso();
  const publicAt = input.shown ? (input.run.publicAt ?? now) : null;
  const publicShowEval = input.shown && input.showEval && input.run.eval !== null;
  const pinned = new Set(input.pinnedCompareIds.slice(0, MODEL_LAB_MAX_PINNED_COMPARES));

  if (mode() === "memory") {
    const existing = memoryRuns.get(input.run.id);
    if (!existing || existing.learnerProfileId !== input.learnerProfileId) throw new Error("MODEL_LAB_RUN_NOT_FOUND");
    const next = { ...existing, publicAt, publicShowEval, updatedAt: now };
    memoryRuns.set(existing.id, next);
    for (const compare of memoryCompares) {
      if (compare.runId !== existing.id || compare.learnerProfileId !== input.learnerProfileId) continue;
      compare.pinnedAt = pinned.has(compare.id) ? (compare.pinnedAt ?? now) : null;
    }
    return {
      run: copyRun(next),
      compares: await listModelLabCompares({ runId: existing.id, learnerProfileId: input.learnerProfileId, limit: 20 }),
    };
  }

  if (!publicColumnsAvailable) throw new Error("MODEL_LAB_PUBLIC_UNAVAILABLE");
  const client = getSupabaseAdminClient();
  const runUpdate = await client
    .from("model_lab_runs")
    .update({ public_at: publicAt, public_show_eval: publicShowEval, updated_at: now })
    .eq("id", input.run.id)
    .eq("learner_profile_id", input.learnerProfileId)
    .select(`${RUN_FIELDS}, ${RUN_PUBLIC_FIELDS}`)
    .single();
  if (runUpdate.error) {
    if (isMissingPublicColumnError(runUpdate.error)) {
      publicColumnsAvailable = false;
      throw new Error("MODEL_LAB_PUBLIC_UNAVAILABLE");
    }
    throw new Error(`MODEL_LAB_PUBLIC_UPDATE_FAILED:${runUpdate.error.message}`);
  }

  const unpin = await client
    .from("model_lab_compares")
    .update({ pinned_at: null })
    .eq("run_id", input.run.id)
    .eq("learner_profile_id", input.learnerProfileId)
    .not("pinned_at", "is", null);
  if (unpin.error) throw new Error(`MODEL_LAB_PUBLIC_UPDATE_FAILED:${unpin.error.message}`);
  const ids = [...pinned].filter(isUuid);
  if (ids.length) {
    const pin = await client
      .from("model_lab_compares")
      .update({ pinned_at: now })
      .eq("run_id", input.run.id)
      .eq("learner_profile_id", input.learnerProfileId)
      .in("id", ids);
    if (pin.error) throw new Error(`MODEL_LAB_PUBLIC_UPDATE_FAILED:${pin.error.message}`);
  }
  return {
    run: runFromRow(runUpdate.data as unknown as RunRow),
    compares: await listModelLabCompares({ runId: input.run.id, learnerProfileId: input.learnerProfileId, limit: 20 }),
  };
}

/**
 * Finished runs the learner chose to show publicly (newest first, at most
 * `limit`), each with its pinned compares. Never throws: a missing migration
 * or a failed read means nothing is shown.
 */
export async function listPublicModelLabRuns(
  learnerProfileId: string,
  limit = 3,
): Promise<Array<{ run: ModelLabRun; pinnedCompares: ModelLabCompare[] }>> {
  try {
    if (mode() === "memory") {
      return [...memoryRuns.values()]
        .filter((run) => run.learnerProfileId === learnerProfileId && run.status === "ready" && run.publicAt)
        .sort((a, b) => (b.publicAt ?? "").localeCompare(a.publicAt ?? ""))
        .slice(0, limit)
        .map((run) => ({
          run: copyRun(run),
          pinnedCompares: memoryCompares
            .filter((c) => c.runId === run.id && c.learnerProfileId === learnerProfileId && c.pinnedAt)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
            .slice(0, MODEL_LAB_MAX_PINNED_COMPARES)
            .map(copyCompare),
        }));
    }
    if (!publicColumnsAvailable) return [];
    const client = getSupabaseAdminClient();
    const runs = await client
      .from("model_lab_runs")
      .select(`${RUN_FIELDS}, ${RUN_PUBLIC_FIELDS}`)
      .eq("learner_profile_id", learnerProfileId)
      .eq("status", "ready")
      .not("public_at", "is", null)
      .order("public_at", { ascending: false })
      .limit(limit);
    if (runs.error) {
      if (isMissingPublicColumnError(runs.error)) publicColumnsAvailable = false;
      console.error("[model-lab] public runs read failed", { code: runs.error.code ?? null });
      return [];
    }
    const rows = ((runs.data ?? []) as unknown as RunRow[]).map(runFromRow);
    if (!rows.length) return [];
    const compares = await client
      .from("model_lab_compares")
      .select(`${COMPARE_FIELDS}, ${COMPARE_PUBLIC_FIELDS}`)
      .eq("learner_profile_id", learnerProfileId)
      .in(
        "run_id",
        rows.map((run) => run.id),
      )
      .not("pinned_at", "is", null)
      .order("created_at", { ascending: true });
    const pinned = compares.error ? [] : ((compares.data ?? []) as unknown as CompareRow[]).map(compareFromRow);
    return rows.map((run) => ({
      run,
      pinnedCompares: pinned.filter((c) => c.runId === run.id).slice(0, MODEL_LAB_MAX_PINNED_COMPARES),
    }));
  } catch (error) {
    console.error("[model-lab] public runs read failed", error instanceof Error ? error.message.slice(0, 200) : "UNKNOWN");
    return [];
  }
}
