/**
 * Shared OpenAI Responses API plumbing. Originally extracted from
 * `apps/web/lib/runtime.ts` (`generateTutorReply` pattern) into
 * `apps/web/lib/openai-responses.ts`; moved here so the worker
 * (`apps/worker`) can run the exact same client for artifact content
 * generation. The web module re-exports this file behind a `server-only`
 * guard — new LLM features must use this client, never bespoke fetch code.
 *
 * Model ids are chosen here only, by tier (resolveOpenAiModelForTier). Every
 * call has a timeout, one retry on transient errors and one `[ai]` log line.
 * A second model is tried only when OPENAI_FALLBACK_MODEL is set.
 *
 * Failure contract:
 * - `OPENAI_API_KEY_MISSING` when the key is absent.
 * - `OPENAI_RESPONSE_FAILED:<status|timeout|network>:<detail>` on failures.
 * - `OPENAI_EMPTY_RESPONSE` when no output text is returned.
 */

export type OpenAiResponsesPayload = {
  model?: string;
  output_text?: string;
  output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
  usage?: { input_tokens?: number; output_tokens?: number } | null;
};

// ──────────────────────────────────────────────────────────────────────────
// Model tiers: the one place that decides which model a call runs on.
// ──────────────────────────────────────────────────────────────────────────

/**
 * - `writing`: the writing users judge us on (résumé lines, proof site copy).
 *   Env OPENAI_WRITING_MODEL.
 * - `everyday`: chat and everyday drafting. Env OPENAI_MODEL.
 * - `background`: high-volume work nobody waits on (news summaries, re-scores,
 *   graders, training-pair prep). Env OPENAI_FAST_MODEL, falling back to the
 *   everyday model.
 */
export type OpenAiModelTier = "writing" | "everyday" | "background";

/** Defaults when no env is set. Changing these changes production behaviour. */
export const OPENAI_DEFAULT_MODELS = {
  writing: "gpt-4.1",
  everyday: "gpt-4.1-mini",
} as const;

function envModel(name: string): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

export function resolveOpenAiModelForTier(tier: OpenAiModelTier): string {
  if (tier === "writing") return envModel("OPENAI_WRITING_MODEL") ?? OPENAI_DEFAULT_MODELS.writing;
  const everyday = envModel("OPENAI_MODEL") ?? OPENAI_DEFAULT_MODELS.everyday;
  if (tier === "background") return envModel("OPENAI_FAST_MODEL") ?? everyday;
  return everyday;
}

/** The everyday model (env OPENAI_MODEL). */
export function resolveOpenAiModel() {
  return resolveOpenAiModelForTier("everyday");
}

/**
 * Model for short rewriting jobs where wording quality matters and volume is
 * low (résumé line updates, proof site copy). The small default model tends
 * to hand lines back unchanged; this one rewrites them. Override with
 * OPENAI_WRITING_MODEL.
 */
export function resolveOpenAiWritingModel() {
  return resolveOpenAiModelForTier("writing");
}

/** The background model (env OPENAI_FAST_MODEL, else the everyday model). */
export function resolveOpenAiFastModel() {
  return resolveOpenAiModelForTier("background");
}

/**
 * A call that names a model but no tier gets the tier whose model it is, so
 * its timeout matches (a writing-model call waits longer).
 */
function inferTier(model: string): OpenAiModelTier {
  if (model === resolveOpenAiModelForTier("writing")) return "writing";
  if (model === resolveOpenAiModelForTier("everyday")) return "everyday";
  if (model === resolveOpenAiModelForTier("background")) return "background";
  return "everyday";
}

export function extractOpenAiOutputText(data: OpenAiResponsesPayload) {
  const fromOutputText = typeof data.output_text === "string" ? data.output_text.trim() : "";
  if (fromOutputText) return fromOutputText;
  const firstText = data.output
    ?.flatMap((entry) => entry.content ?? [])
    .find((entry) => entry.type === "output_text" || entry.type === "text")?.text;
  return firstText?.trim() || "";
}

// ──────────────────────────────────────────────────────────────────────────
// Timeouts, retry and fallback
// ──────────────────────────────────────────────────────────────────────────

export const OPENAI_DEFAULT_TIMEOUT_MS: Record<OpenAiModelTier, number> = {
  writing: 90_000,
  everyday: 45_000,
  background: 45_000,
};

const MIN_TIMEOUT_MS = 1_000;
const MAX_TIMEOUT_MS = 600_000;
/** Longest Retry-After we wait for before the one retry. */
const MAX_RETRY_AFTER_MS = 5_000;

/** Env OPENAI_TIMEOUT_MS as a whole number of ms within 1 s to 10 min, or null. */
export function parseOpenAiTimeoutEnv(raw: string | undefined): number | null {
  const value = raw?.trim();
  if (!value || !/^\d+$/.test(value)) return null;
  const ms = Number(value);
  if (!Number.isSafeInteger(ms) || ms < MIN_TIMEOUT_MS || ms > MAX_TIMEOUT_MS) return null;
  return ms;
}

function resolveTimeoutMs(tier: OpenAiModelTier, override: number | undefined): number {
  if (typeof override === "number" && Number.isFinite(override) && override > 0) return Math.min(override, MAX_TIMEOUT_MS);
  return parseOpenAiTimeoutEnv(process.env.OPENAI_TIMEOUT_MS) ?? OPENAI_DEFAULT_TIMEOUT_MS[tier];
}

/** Retry-After as seconds or an HTTP date, capped; null when absent or unreadable. */
export function parseRetryAfterMs(header: string | null | undefined, now = Date.now()): number | null {
  const value = header?.trim();
  if (!value) return null;
  let ms: number | null = null;
  if (/^\d+(\.\d+)?$/.test(value)) ms = Math.round(Number(value) * 1000);
  else {
    const at = Date.parse(value);
    if (Number.isFinite(at)) ms = Math.max(0, at - now);
  }
  if (ms === null || !Number.isFinite(ms)) return null;
  return Math.min(ms, MAX_RETRY_AFTER_MS);
}

/** Swappable in tests so retries do not really wait. */
export const openAiClientTiming = {
  now: () => Date.now(),
  sleep: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  /** 200 to 600 ms. */
  jitterMs: () => 200 + Math.floor(Math.random() * 400),
  /**
   * Under a deadline, no attempt (first, retry, temperature retry or
   * fallback) starts with less time than this left.
   */
  minAttemptMs: 8_000,
};

/** Margin kept for the rest of a request's work after the model calls. */
export const AI_DEADLINE_MARGIN_MS = 9_000;

/**
 * The deadline for every model call in one request: the route's maxDuration
 * (seconds; Vercel's default is 300) minus a margin for the rest of the work.
 * Compute it once at the start of the request and pass it to each call.
 */
export function aiDeadlineFor(maxDurationSeconds: number, options: { marginMs?: number; now?: number } = {}): number {
  const now = options.now ?? openAiClientTiming.now();
  return now + maxDurationSeconds * 1000 - (options.marginMs ?? AI_DEADLINE_MARGIN_MS);
}

type AttemptFailure =
  | { kind: "http"; status: number; detail: string; retryAfterMs: number | null }
  | { kind: "timeout"; timeoutMs: number }
  | { kind: "deadline" }
  | { kind: "network"; detail: string }
  | { kind: "empty" };

class AttemptError extends Error {
  constructor(readonly failure: AttemptFailure) {
    super(failureMessage(failure));
  }
}

function failureMessage(failure: AttemptFailure): string {
  switch (failure.kind) {
    case "http":
      return `OPENAI_RESPONSE_FAILED:${failure.status}:${failure.detail}`;
    case "timeout":
      return `OPENAI_RESPONSE_FAILED:timeout:no answer after ${failure.timeoutMs} ms`;
    case "deadline":
      return "OPENAI_RESPONSE_FAILED:timeout:the request's time budget is used up";
    case "network":
      return `OPENAI_RESPONSE_FAILED:network:${failure.detail}`;
    case "empty":
      return "OPENAI_EMPTY_RESPONSE";
  }
}

function isRetryable(failure: AttemptFailure): boolean {
  if (failure.kind === "timeout" || failure.kind === "network") return true;
  if (failure.kind !== "http") return false;
  return failure.status === 408 || failure.status === 409 || failure.status === 429 || failure.status >= 500;
}

/**
 * Models that have answered "temperature is not supported" in this process.
 * Later calls leave the setting out from the start instead of paying for a
 * rejected request every time.
 */
const modelsWithoutTemperature = new Set<string>();

/** For tests: forget which models rejected `temperature`. */
export function resetTemperatureMemoForTests() {
  modelsWithoutTemperature.clear();
}

function temperatureFor(model: string, requested: number | undefined): number | null {
  return modelsWithoutTemperature.has(model) ? null : (requested ?? 0.2);
}

/** A 400 saying the model does not take `temperature`. */
function isTemperatureUnsupported(failure: AttemptFailure): boolean {
  if (failure.kind !== "http" || failure.status !== 400) return false;
  const detail = failure.detail.toLowerCase();
  return detail.includes("temperature") && /unsupported|not supported|does not support/.test(detail);
}

/** A 400 saying some parameter is not supported by this model. */
function isUnsupportedParameter(failure: AttemptFailure): boolean {
  if (failure.kind !== "http" || failure.status !== 400) return false;
  const detail = failure.detail.toLowerCase();
  return /unsupported (parameter|value)|not supported|does not support/.test(detail);
}

function fallbackApplies(failure: AttemptFailure): boolean {
  if (failure.kind === "timeout") return true;
  if (failure.kind !== "http") return false;
  return failure.status >= 500 || failure.status === 404 || isUnsupportedParameter(failure);
}

// ──────────────────────────────────────────────────────────────────────────
// One structured log line per call
// ──────────────────────────────────────────────────────────────────────────

export type OpenAiCallLog = {
  /** "image": the Images API client (openai-images.ts). */
  tier: OpenAiModelTier | "image";
  model: string;
  feature: string;
  durationMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  attempts: number;
  fallbackUsed: boolean;
  /** "cancelled": a stream the caller stopped reading (the learner left). */
  outcome: "ok" | "error" | "cancelled";
  /** On errors: "http_429", "timeout", "network", "empty", ... Never the provider's text. */
  errorKind?: string;
};

function errorKindOf(failure: AttemptFailure): string {
  if (failure.kind === "deadline") return "timeout";
  return failure.kind === "http" ? `http_${failure.status}` : failure.kind;
}

/** Logs metadata only: never prompts, outputs or keys. */
export function logOpenAiCall(entry: OpenAiCallLog) {
  console.log(`[ai] ${JSON.stringify(entry)}`);
}

// ──────────────────────────────────────────────────────────────────────────
// The client
// ──────────────────────────────────────────────────────────────────────────

export type OpenAiCallInput = {
  prompt: string;
  temperature?: number;
  /** An explicit model id; otherwise the tier's model. */
  model?: string;
  /** Which tier this call is (default: the tier of `model`, else "everyday"). */
  tier?: OpenAiModelTier;
  /** A short label for the log line, e.g. "career-map". */
  feature?: string;
  /** Overrides the tier's timeout and OPENAI_TIMEOUT_MS (per attempt). */
  timeoutMs?: number;
  /**
   * Absolute deadline (epoch ms) for the whole call, retries and fallback
   * included; see aiDeadlineFor. Each attempt gets the smaller of its own
   * timeout and the time left.
   */
  deadlineAt?: number;
  /** The same, as a budget in ms from the start of this call. */
  totalBudgetMs?: number;
  textFormat?: { type: string } & Record<string, unknown>;
  maxOutputTokens?: number;
};

export type OpenAiCallResult = {
  text: string;
  /** The model id that produced `text` (the fallback model when it was used). */
  model: string;
  /** The model id the API reported, when it sent one (may carry a date suffix). */
  responseModel: string | null;
  tier: OpenAiModelTier;
  inputTokens: number | null;
  outputTokens: number | null;
  attempts: number;
  fallbackUsed: boolean;
};

type AttemptSuccess = { text: string; responseModel: string | null; inputTokens: number | null; outputTokens: number | null };

async function attemptOnce(input: {
  apiKey: string;
  model: string;
  prompt: string;
  temperature: number | null;
  textFormat?: OpenAiCallInput["textFormat"];
  maxOutputTokens?: number;
  timeoutMs: number;
}): Promise<AttemptSuccess> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, input.timeoutMs);
  try {
    let response: Response;
    try {
      response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
          authorization: `Bearer ${input.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: input.model,
          input: input.prompt,
          ...(input.temperature === null ? {} : { temperature: input.temperature }),
          ...(input.textFormat ? { text: { format: input.textFormat } } : {}),
          ...(input.maxOutputTokens ? { max_output_tokens: input.maxOutputTokens } : {}),
        }),
        signal: controller.signal,
      });
    } catch (error) {
      if (timedOut) throw new AttemptError({ kind: "timeout", timeoutMs: input.timeoutMs });
      const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
      throw new AttemptError({ kind: "network", detail: detail.slice(0, 120) });
    }

    if (!response.ok) {
      let detail = "";
      try {
        detail = await response.text();
      } catch {
        if (timedOut) throw new AttemptError({ kind: "timeout", timeoutMs: input.timeoutMs });
      }
      const retryAfterMs = parseRetryAfterMs(response.headers?.get?.("retry-after"));
      throw new AttemptError({ kind: "http", status: response.status, detail: detail.slice(0, 200), retryAfterMs });
    }

    let data: OpenAiResponsesPayload;
    try {
      data = (await response.json()) as OpenAiResponsesPayload;
    } catch (error) {
      if (timedOut) throw new AttemptError({ kind: "timeout", timeoutMs: input.timeoutMs });
      // A cut-off or malformed 200 body is a transport failure: retry it like
      // one, and report it with the error prefix callers already match on.
      const detail = error instanceof Error ? error.message : String(error);
      throw new AttemptError({ kind: "network", detail: `invalid response body: ${detail}`.slice(0, 120) });
    }
    const text = extractOpenAiOutputText(data);
    if (!text) throw new AttemptError({ kind: "empty" });
    const usage = data.usage ?? null;
    return {
      text,
      responseModel: typeof data.model === "string" ? data.model : null,
      inputTokens: typeof usage?.input_tokens === "number" ? usage.input_tokens : null,
      outputTokens: typeof usage?.output_tokens === "number" ? usage.output_tokens : null,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The Responses API call with its plumbing: per-tier model and timeout, one
 * retry on transient errors, a retry without `temperature` when a model
 * rejects it, an optional fallback model (env OPENAI_FALLBACK_MODEL), and one
 * `[ai]` log line. Returns the text and the model that answered.
 *
 * Failure contract (unchanged for callers):
 * - `OPENAI_API_KEY_MISSING` when the key is absent (nothing is sent).
 * - `OPENAI_RESPONSE_FAILED:<status>:<detail>` on HTTP errors,
 *   `OPENAI_RESPONSE_FAILED:timeout:...` and `OPENAI_RESPONSE_FAILED:network:...`
 *   when no answer came back.
 * - `OPENAI_EMPTY_RESPONSE` when no output text is returned.
 */
export async function callOpenAiResponsesDetailed(input: OpenAiCallInput): Promise<OpenAiCallResult> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY_MISSING");
  }

  const model = input.model ?? resolveOpenAiModelForTier(input.tier ?? "everyday");
  const tier = input.tier ?? inferTier(model);
  const feature = input.feature?.trim() || "unlabelled";
  const timeoutMs = resolveTimeoutMs(tier, input.timeoutMs);
  const started = openAiClientTiming.now();
  const deadline = resolveDeadline(input, started);
  /** Time left before the deadline (Infinity without one). */
  const left = () => (deadline === null ? Number.POSITIVE_INFINITY : deadline - openAiClientTiming.now());
  /** Whether another attempt may start, after waiting `waitMs` first. */
  const canStart = (waitMs = 0) => left() - waitMs >= openAiClientTiming.minAttemptMs;
  let attempts = 0;
  let fallbackUsed = false;
  let temperature: number | null = temperatureFor(model, input.temperature);

  const run = (modelId: string) => {
    attempts += 1;
    return attemptOnce({
      apiKey,
      model: modelId,
      prompt: input.prompt,
      temperature,
      textFormat: input.textFormat,
      maxOutputTokens: input.maxOutputTokens,
      timeoutMs: Math.max(1, Math.min(timeoutMs, left())),
    });
  };

  const finish = (result: AttemptSuccess, answeredBy: string): OpenAiCallResult => {
    logOpenAiCall({
      tier,
      model: answeredBy,
      feature,
      durationMs: openAiClientTiming.now() - started,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      attempts,
      fallbackUsed,
      outcome: "ok",
    });
    return { ...result, model: answeredBy, tier, attempts, fallbackUsed };
  };

  const fail = (error: unknown, lastModel: string): never => {
    logOpenAiCall({
      tier,
      model: lastModel,
      feature,
      durationMs: openAiClientTiming.now() - started,
      inputTokens: null,
      outputTokens: null,
      attempts,
      fallbackUsed,
      outcome: "error",
      errorKind: error instanceof AttemptError ? errorKindOf(error.failure) : "unknown",
    });
    if (error instanceof AttemptError) throw new Error(error.message);
    throw error;
  };

  // Not enough time left to try at all: the same timeout error, nothing sent.
  if (!canStart()) return fail(new AttemptError({ kind: "deadline" }), model);

  // Primary model: one retry on a transient error, and one retry without
  // temperature if the model rejects it. Neither counts against the other.
  // Under a deadline, a repeat starts only with enough time left; otherwise
  // the last error is the answer.
  let retried = false;
  let droppedTemperature = false;
  for (;;) {
    try {
      return finish(await run(model), model);
    } catch (error) {
      if (!(error instanceof AttemptError)) return fail(error, model);
      if (!droppedTemperature && temperature !== null && isTemperatureUnsupported(error.failure)) {
        if (!canStart()) return fail(error, model);
        droppedTemperature = true;
        temperature = null;
        modelsWithoutTemperature.add(model);
        continue;
      }
      if (!retried && isRetryable(error.failure)) {
        const wait = error.failure.kind === "http" && error.failure.retryAfterMs !== null ? error.failure.retryAfterMs : openAiClientTiming.jitterMs();
        if (!canStart(wait)) return fail(error, model);
        retried = true;
        await openAiClientTiming.sleep(wait);
        continue;
      }
      const fallback = envModel("OPENAI_FALLBACK_MODEL");
      if (!fallback || fallback === model || !fallbackApplies(error.failure) || !canStart()) return fail(error, model);
      break;
    }
  }

  // Fallback model: one attempt, with the caller's temperature.
  const fallbackModel = envModel("OPENAI_FALLBACK_MODEL") as string;
  fallbackUsed = true;
  temperature = temperatureFor(fallbackModel, input.temperature);
  try {
    return finish(await run(fallbackModel), fallbackModel);
  } catch (error) {
    // The fallback model may refuse `temperature` too: remember it and ask once more without.
    if (error instanceof AttemptError && temperature !== null && isTemperatureUnsupported(error.failure) && canStart()) {
      modelsWithoutTemperature.add(fallbackModel);
      temperature = null;
      try {
        return finish(await run(fallbackModel), fallbackModel);
      } catch (again) {
        return fail(again, fallbackModel);
      }
    }
    return fail(error, fallbackModel);
  }
}

function resolveDeadline(input: Pick<OpenAiCallInput, "deadlineAt" | "totalBudgetMs">, started: number): number | null {
  const candidates: number[] = [];
  if (typeof input.deadlineAt === "number" && Number.isFinite(input.deadlineAt)) candidates.push(input.deadlineAt);
  if (typeof input.totalBudgetMs === "number" && Number.isFinite(input.totalBudgetMs)) candidates.push(started + input.totalBudgetMs);
  return candidates.length ? Math.min(...candidates) : null;
}

/** `callOpenAiResponsesDetailed`, returning only the text. */
export async function callOpenAiResponses(input: OpenAiCallInput): Promise<string> {
  return (await callOpenAiResponsesDetailed(input)).text;
}

/**
 * Streaming variant of `callOpenAiResponses` for the tutor chat: the same
 * provider, endpoint and model resolution, with `stream: true`. Yields the
 * output text as it arrives.
 *
 * Failure contract matches the non-streaming client:
 * - `OPENAI_API_KEY_MISSING` when the key is absent.
 * - `OPENAI_RESPONSE_FAILED:<status>:<detail>` on HTTP errors, and
 *   `OPENAI_RESPONSE_FAILED:stream:<detail>` when the stream reports a failure.
 * - `OPENAI_EMPTY_RESPONSE` when the stream ends without any text.
 */

export type OpenAiStreamEvent = { type: string; data: Record<string, unknown> | null };

/**
 * Splits a buffer of server-sent events into complete events plus the
 * unfinished remainder. Pure, so it can be unit tested without a network.
 */
export function parseOpenAiStreamBuffer(buffer: string): { events: OpenAiStreamEvent[]; rest: string } {
  const normalized = buffer.replace(/\r\n/g, "\n");
  const blocks = normalized.split("\n\n");
  const rest = blocks.pop() ?? "";
  const events: OpenAiStreamEvent[] = [];
  for (const block of blocks) {
    let eventName: string | null = null;
    const dataLines: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) eventName = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
    }
    if (!dataLines.length && !eventName) continue;
    const raw = dataLines.join("\n");
    if (raw === "[DONE]") {
      events.push({ type: "done", data: null });
      continue;
    }
    let data: Record<string, unknown> | null = null;
    try {
      const parsed = raw ? JSON.parse(raw) : null;
      data = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
    } catch {
      data = null;
    }
    const type = typeof data?.type === "string" ? data.type : eventName ?? "unknown";
    events.push({ type, data });
  }
  return { events, rest };
}

function streamFailureDetail(data: Record<string, unknown> | null): string {
  const response = data?.response as { error?: { message?: unknown } } | undefined;
  const error = (data?.error as { message?: unknown } | undefined) ?? response?.error;
  const message = typeof error?.message === "string" ? error.message : typeof data?.message === "string" ? data.message : "unknown";
  return message.slice(0, 200);
}

export async function* streamOpenAiResponses(input: {
  prompt: string;
  temperature?: number;
  model?: string;
  tier?: OpenAiModelTier;
  /** A short label for the log line. */
  feature?: string;
  maxOutputTokens?: number;
  signal?: AbortSignal;
  /**
   * Absolute deadline (epoch ms; see aiDeadlineFor). The stream is stopped
   * there and throws `OPENAI_RESPONSE_FAILED:timeout:...`, so the route can
   * end with its own message before the platform kills the request.
   */
  deadlineAt?: number;
}): AsyncGenerator<string, void, void> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY_MISSING");
  }

  const model = input.model ?? resolveOpenAiModelForTier(input.tier ?? "everyday");
  const tier = input.tier ?? inferTier(model);
  const started = Date.now();
  const seen: { usage: { input_tokens?: unknown; output_tokens?: unknown } | null } = { usage: null };
  // Stays "cancelled" when the caller stops reading early.
  let outcome: OpenAiCallLog["outcome"] = "cancelled";
  let errorKind: string | undefined;
  let attempts = 1;
  // No per-attempt timeout or retry here: a chat stream can run long. The
  // caller's signal or the deadline stops it. One log line when it ends.
  const deadline = typeof input.deadlineAt === "number" && Number.isFinite(input.deadlineAt) ? input.deadlineAt : null;
  const stop = new AbortController();
  let deadlineHit = false;
  const onCallerAbort = () => stop.abort();
  if (input.signal?.aborted) stop.abort();
  input.signal?.addEventListener("abort", onCallerAbort);
  let deadlineTimer: ReturnType<typeof setTimeout> | null = null;
  try {
    if (deadline !== null) {
      if (deadline - openAiClientTiming.now() < openAiClientTiming.minAttemptMs) {
        throw new Error(failureMessage({ kind: "deadline" }));
      }
      deadlineTimer = setTimeout(() => {
        deadlineHit = true;
        stop.abort();
      }, deadline - openAiClientTiming.now());
    }
    try {
      // Decided once, by what this request sends: another request may add
      // the model to the memo while this one is in flight.
      const firstTemperature = temperatureFor(model, input.temperature);
      try {
        yield* streamOnce(firstTemperature);
      } catch (error) {
        // The model does not take `temperature`: the request was refused
        // before any text arrived, so it is safe to send it again without.
        const refused = /^OPENAI_RESPONSE_FAILED:400:(.*)$/s.exec(error instanceof Error ? error.message : "");
        if (deadlineHit || !refused || firstTemperature === null) throw error;
        if (!isTemperatureUnsupported({ kind: "http", status: 400, detail: refused[1], retryAfterMs: null })) throw error;
        modelsWithoutTemperature.add(model);
        attempts = 2;
        yield* streamOnce(null);
      }
    } catch (error) {
      if (deadlineHit) throw new Error(failureMessage({ kind: "deadline" }));
      throw error;
    }
    outcome = "ok";
  } catch (error) {
    if (!input.signal?.aborted) {
      outcome = "error";
      const message = error instanceof Error ? error.message : String(error);
      const status = /^OPENAI_RESPONSE_FAILED:(\d+)/.exec(message)?.[1];
      errorKind = status
        ? `http_${status}`
        : message.startsWith("OPENAI_EMPTY_RESPONSE")
          ? "empty"
          : message.startsWith("OPENAI_RESPONSE_FAILED:stream")
            ? "stream"
            : message.startsWith("OPENAI_RESPONSE_FAILED:timeout")
              ? "timeout"
            : message.startsWith("OPENAI_API_KEY_MISSING")
              ? "config"
              : "network";
    }
    throw error;
  } finally {
    if (deadlineTimer) clearTimeout(deadlineTimer);
    input.signal?.removeEventListener("abort", onCallerAbort);
    logOpenAiCall({
      tier,
      model,
      feature: input.feature?.trim() || "unlabelled",
      durationMs: Date.now() - started,
      inputTokens: typeof seen.usage?.input_tokens === "number" ? seen.usage.input_tokens : null,
      outputTokens: typeof seen.usage?.output_tokens === "number" ? seen.usage.output_tokens : null,
      attempts,
      fallbackUsed: false,
      outcome,
      ...(errorKind ? { errorKind } : {}),
    });
  }

  async function* streamOnce(temperature: number | null): AsyncGenerator<string, void, void> {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        accept: "text/event-stream",
      },
      body: JSON.stringify({
        model,
        input: input.prompt,
        ...(temperature === null ? {} : { temperature }),
        stream: true,
        ...(input.maxOutputTokens ? { max_output_tokens: input.maxOutputTokens } : {}),
      }),
      signal: stop.signal,
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`OPENAI_RESPONSE_FAILED:${response.status}:${detail.slice(0, 200)}`);
    }
    if (!response.body) {
      throw new Error("OPENAI_RESPONSE_FAILED:stream:no body");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let produced = false;
    try {
      while (true) {
        const { value, done } = await reader.read();
        buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
        // At the end of the stream, flush a final event that has no blank line after it.
        const parsed = parseOpenAiStreamBuffer(done ? `${buffer}\n\n` : buffer);
        buffer = parsed.rest;
        for (const event of parsed.events) {
          if (event.type === "response.output_text.delta") {
            const delta = typeof event.data?.delta === "string" ? event.data.delta : "";
            if (delta) {
              produced = true;
              yield delta;
            }
          } else if (event.type === "response.failed" || event.type === "error") {
            throw new Error(`OPENAI_RESPONSE_FAILED:stream:${streamFailureDetail(event.data)}`);
          } else if (event.type === "response.completed" || event.type === "response.incomplete" || event.type === "done") {
            const finalResponse = event.data?.response as { usage?: { input_tokens?: unknown; output_tokens?: unknown } } | undefined;
            seen.usage = finalResponse?.usage ?? null;
            if (!produced) throw new Error("OPENAI_EMPTY_RESPONSE");
            return;
          }
        }
        if (done) break;
      }
    } finally {
      // Stops the upstream request when the caller stops early (e.g. the learner left the page).
      reader.cancel().catch(() => undefined);
    }
    if (!produced) {
      throw new Error("OPENAI_EMPTY_RESPONSE");
    }
  }
}
