import "server-only";

/**
 * Calls the Python function `api/model_lab_river.py` (River's training client
 * is Python only). Server-to-server on the same deployment: the URL comes from
 * the incoming request's origin, the shared secret is CRON_SECRET, and on
 * preview deployments (Vercel SSO protection) the signed-in visitor's
 * `_vercel_jwt` cookie, or the automation bypass secret when set, gets the
 * call through. The checkpoint path never leaves the server.
 */

export type ModelLabCallContext = { origin: string; vercelJwt: string | null };

export class ModelLabRiverError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(`${code}:${message}`);
  }
}

export function modelLabCallContext(req: { url: string; headers: Headers }): ModelLabCallContext {
  const origin = new URL(req.url).origin;
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie.match(/(?:^|;\s*)_vercel_jwt=([^;]+)/);
  return { origin, vercelJwt: match ? match[1]! : null };
}

export type TrainResult = {
  checkpoint_path: string;
  losses: Array<number | null>;
  steps: number;
  examples: number;
  tokens_per_step: number;
  tokens_trained: number;
  seconds: number;
};

export type SampleResult = { base: string | null; tuned: string | null };

async function callPython<T>(context: ModelLabCallContext, body: Record<string, unknown>, timeoutMs: number): Promise<T> {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) throw new ModelLabRiverError("MODEL_LAB_SECRET_MISSING", "CRON_SECRET is not set.", 503);
  const headers: Record<string, string> = { "content-type": "application/json", "x-model-lab-secret": secret };
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim();
  if (bypass) headers["x-vercel-protection-bypass"] = bypass;
  if (context.vercelJwt) headers.cookie = `_vercel_jwt=${context.vercelJwt}`;

  let response: Response;
  try {
    response = await fetch(`${context.origin}/api/model_lab_river`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    throw new ModelLabRiverError(
      timedOut ? "RIVER_TIMEOUT" : "MODEL_LAB_PYTHON_UNREACHABLE",
      timedOut ? "River did not answer in time." : "The training service did not answer.",
      504,
    );
  }
  const json = (await response.json().catch(() => null)) as
    | ({ ok: true } & T)
    | { ok: false; error?: { code?: string; message?: string } }
    | null;
  if (!json || !response.ok || !json.ok) {
    const failure = json && !json.ok ? json.error : undefined;
    throw new ModelLabRiverError(
      failure?.code ?? `MODEL_LAB_PYTHON_HTTP_${response.status}`,
      (failure?.message ?? "The training service failed.").slice(0, 300),
      response.status || 502,
    );
  }
  return json as T;
}

export function riverTrain(
  context: ModelLabCallContext,
  input: {
    runId: string;
    baseModel: string;
    system: string;
    pairs: Array<{ task: string; text: string }>;
    rank: number;
    learningRate: number;
    maxSteps: number;
    maxTrainTokens: number;
    maxExampleTokens: number;
    deadlineSeconds: number;
  },
): Promise<TrainResult> {
  return callPython<TrainResult>(
    context,
    {
      op: "train",
      run_id: input.runId,
      base_model: input.baseModel,
      system: input.system,
      pairs: input.pairs,
      rank: input.rank,
      learning_rate: input.learningRate,
      max_steps: input.maxSteps,
      max_train_tokens: input.maxTrainTokens,
      max_example_tokens: input.maxExampleTokens,
      deadline_seconds: input.deadlineSeconds,
    },
    (input.deadlineSeconds + 25) * 1000,
  );
}

export function riverSample(
  context: ModelLabCallContext,
  input: {
    baseModel: string;
    system: string;
    task: string;
    checkpointPath: string | null;
    includeBase: boolean;
    timeoutSeconds: number;
  },
): Promise<SampleResult> {
  return callPython<SampleResult>(
    context,
    {
      op: "sample",
      base_model: input.baseModel,
      system: input.system,
      task: input.task,
      checkpoint_path: input.checkpointPath,
      include_base: input.includeBase,
      max_tokens: 700,
      timeout_seconds: input.timeoutSeconds,
    },
    (input.timeoutSeconds + 25) * 1000,
  );
}

export function riverCapabilities(context: ModelLabCallContext): Promise<{ models: string[] }> {
  return callPython<{ models: string[] }>(context, { op: "capabilities" }, 60_000);
}
