/**
 * OpenAI Images API client (one-shot generation), next to the Responses
 * client in openai-responses.ts and following the same rules: the key comes
 * from OPENAI_API_KEY, every call has a per-attempt timeout, at most one retry
 * on a transient failure, and exactly one `[ai]` log line (tier "image") that
 * never carries the prompt.
 *
 * Settings:
 * - OPENAI_IMAGE_MODEL (default `gpt-image-2.6-sunburst`)
 * - OPENAI_IMAGE_QUALITY: low | medium | high | auto (default `medium`)
 *
 * Failure contract: throws `OpenAiImageError` with a stable `kind`:
 * - "config": no OPENAI_API_KEY (message `OPENAI_API_KEY_MISSING`, nothing sent) or the key was refused (401)
 * - "moderation": the prompt was refused (`error.code = "moderation_blocked"`)
 * - "not_enabled": the organisation cannot use image models yet (403, or a 400 / 404 about verification)
 * - "failed": anything else (other 4xx, 5xx, timeout, network, an empty or unreadable answer)
 * 4xx answers are never retried. Network errors, 5xx and timeouts get one
 * retry when the deadline leaves room for it.
 */

import { logOpenAiCall, openAiClientTiming } from "./openai-responses";

export const OPENAI_IMAGE_DEFAULT_MODEL = "gpt-image-2.6-sunburst";
export const OPENAI_IMAGE_DEFAULT_QUALITY = "medium";
/** Per attempt. Image generation can take up to two minutes. */
export const OPENAI_IMAGE_TIMEOUT_MS = 150_000;
/** WebP at this compression keeps a 1536x1024 picture small. */
export const OPENAI_IMAGE_OUTPUT_COMPRESSION = 85;

export type OpenAiImageSize = "1536x1024" | "1024x1024" | "1024x1536";
export type OpenAiImageQuality = "low" | "medium" | "high" | "auto";
export type OpenAiImageMimeType = "image/webp" | "image/png" | "image/jpeg";

export type OpenAiImageErrorKind = "config" | "moderation" | "not_enabled" | "failed";

export class OpenAiImageError extends Error {
  constructor(
    readonly kind: OpenAiImageErrorKind,
    message: string,
    /** For the log line: "http_403", "timeout", "network", "empty", ... */
    readonly detailKind: string,
  ) {
    super(message);
    this.name = "OpenAiImageError";
  }
}

export function resolveOpenAiImageModel(): string {
  return process.env.OPENAI_IMAGE_MODEL?.trim() || OPENAI_IMAGE_DEFAULT_MODEL;
}

export function resolveOpenAiImageQuality(): OpenAiImageQuality {
  const value = process.env.OPENAI_IMAGE_QUALITY?.trim().toLowerCase();
  return value === "low" || value === "medium" || value === "high" || value === "auto" ? value : OPENAI_IMAGE_DEFAULT_QUALITY;
}

export type GenerateImageInput = {
  prompt: string;
  size: OpenAiImageSize;
  /** Overrides OPENAI_IMAGE_QUALITY. */
  quality?: OpenAiImageQuality;
  /** A short label for the log line, e.g. "site-image-cover". */
  feature: string;
  /** Absolute deadline (epoch ms) for the whole call, retry included (see aiDeadlineFor). */
  deadlineAt?: number;
};

export type GenerateImageResult = {
  bytes: Buffer;
  mimeType: OpenAiImageMimeType;
  model: string;
};

type Failure =
  | { kind: "http"; status: number; code: string | null; message: string }
  | { kind: "timeout" }
  | { kind: "network" }
  | { kind: "empty" };

class AttemptError extends Error {
  constructor(readonly failure: Failure) {
    super(failure.kind);
  }
}

/** What the picture actually is, from its first bytes. Null: not an image we serve. */
export function sniffImageMimeType(bytes: Uint8Array): OpenAiImageMimeType | null {
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return "image/webp";
  }
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return null;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

async function attemptOnce(input: { apiKey: string; body: Record<string, unknown>; timeoutMs: number }) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, input.timeoutMs);
  try {
    let response: Response;
    try {
      response = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: { authorization: `Bearer ${input.apiKey}`, "content-type": "application/json" },
        body: JSON.stringify(input.body),
        signal: controller.signal,
      });
    } catch {
      throw new AttemptError(timedOut ? { kind: "timeout" } : { kind: "network" });
    }

    if (!response.ok) {
      let code: string | null = null;
      let message = "";
      try {
        const payload = (await response.json()) as { error?: { code?: unknown; message?: unknown; type?: unknown } } | null;
        code = typeof payload?.error?.code === "string" ? payload.error.code : null;
        message = typeof payload?.error?.message === "string" ? payload.error.message.slice(0, 300) : "";
      } catch {
        if (timedOut) throw new AttemptError({ kind: "timeout" });
      }
      throw new AttemptError({ kind: "http", status: response.status, code, message });
    }

    let payload: { data?: Array<{ b64_json?: unknown }>; usage?: Record<string, unknown> | null } | null;
    try {
      payload = (await response.json()) as typeof payload;
    } catch {
      throw new AttemptError(timedOut ? { kind: "timeout" } : { kind: "network" });
    }
    const b64 = payload?.data?.[0]?.b64_json;
    if (typeof b64 !== "string" || !b64) throw new AttemptError({ kind: "empty" });
    const bytes = Buffer.from(b64, "base64");
    const mimeType = sniffImageMimeType(bytes);
    if (!mimeType) throw new AttemptError({ kind: "empty" });
    const usage = payload?.usage && typeof payload.usage === "object" ? payload.usage : null;
    return {
      bytes,
      mimeType,
      inputTokens: numberOrNull(usage?.input_tokens),
      outputTokens: numberOrNull(usage?.output_tokens),
    };
  } finally {
    clearTimeout(timer);
  }
}

function isRetryable(failure: Failure): boolean {
  if (failure.kind === "timeout" || failure.kind === "network") return true;
  return failure.kind === "http" && failure.status >= 500;
}

function toImageError(failure: Failure): OpenAiImageError {
  if (failure.kind === "timeout") return new OpenAiImageError("failed", "OPENAI_IMAGE_FAILED:timeout", "timeout");
  if (failure.kind === "network") return new OpenAiImageError("failed", "OPENAI_IMAGE_FAILED:network", "network");
  if (failure.kind === "empty") return new OpenAiImageError("failed", "OPENAI_IMAGE_FAILED:empty", "empty");
  // OpenAI's own error code (never learner text), so a refused setting can be told from a bad model id in the log.
  const code = failure.code ? failure.code.replace(/[^a-z0-9_.-]/gi, "").slice(0, 40) : "";
  const detailKind = code ? `http_${failure.status}:${code}` : `http_${failure.status}`;
  const text = `${failure.code ?? ""} ${failure.message}`.toLowerCase();
  if (failure.code === "moderation_blocked" || (failure.status === 400 && /moderation_blocked|safety system/.test(text))) {
    return new OpenAiImageError("moderation", "OPENAI_IMAGE_MODERATION_BLOCKED", detailKind);
  }
  if (failure.status === 401) return new OpenAiImageError("config", "OPENAI_IMAGE_KEY_REFUSED", detailKind);
  // 403, or a 400 / 404 that says the organisation must be verified. A 429 (quota) that mentions verifying is not this.
  if (failure.status === 403 || ((failure.status === 400 || failure.status === 404) && /\bverif(y|ied|ication)\b/.test(text))) {
    return new OpenAiImageError("not_enabled", "OPENAI_IMAGE_NOT_ENABLED", detailKind);
  }
  return new OpenAiImageError("failed", `OPENAI_IMAGE_FAILED:${failure.status}`, detailKind);
}

/**
 * One picture from the Images API. Output is WebP at compression 85. Returns
 * the bytes, their real MIME type (checked from the bytes) and the model id.
 */
export async function generateImage(input: GenerateImageInput): Promise<GenerateImageResult> {
  const model = resolveOpenAiImageModel();
  const feature = input.feature.trim() || "unlabelled";
  const started = openAiClientTiming.now();
  let attempts = 0;

  const log = (outcome: "ok" | "error", extra: { inputTokens?: number | null; outputTokens?: number | null; errorKind?: string } = {}) =>
    logOpenAiCall({
      tier: "image",
      model,
      feature,
      durationMs: openAiClientTiming.now() - started,
      inputTokens: extra.inputTokens ?? null,
      outputTokens: extra.outputTokens ?? null,
      attempts,
      fallbackUsed: false,
      outcome,
      ...(extra.errorKind ? { errorKind: extra.errorKind } : {}),
    });

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    log("error", { errorKind: "config" });
    throw new OpenAiImageError("config", "OPENAI_API_KEY_MISSING", "config");
  }

  const deadline = typeof input.deadlineAt === "number" && Number.isFinite(input.deadlineAt) ? input.deadlineAt : null;
  const left = () => (deadline === null ? Number.POSITIVE_INFINITY : deadline - openAiClientTiming.now());
  const canStart = (waitMs = 0) => left() - waitMs >= openAiClientTiming.minAttemptMs;

  const body = {
    model,
    prompt: input.prompt,
    size: input.size,
    quality: input.quality ?? resolveOpenAiImageQuality(),
    output_format: "webp",
    output_compression: OPENAI_IMAGE_OUTPUT_COMPRESSION,
    moderation: "auto",
    n: 1,
  };

  if (!canStart()) {
    log("error", { errorKind: "timeout" });
    throw new OpenAiImageError("failed", "OPENAI_IMAGE_FAILED:timeout", "timeout");
  }

  for (;;) {
    attempts += 1;
    try {
      const result = await attemptOnce({ apiKey, body, timeoutMs: Math.max(1, Math.min(OPENAI_IMAGE_TIMEOUT_MS, left())) });
      log("ok", { inputTokens: result.inputTokens, outputTokens: result.outputTokens });
      return { bytes: result.bytes, mimeType: result.mimeType, model };
    } catch (error) {
      if (!(error instanceof AttemptError)) {
        log("error", { errorKind: "unknown" });
        throw new OpenAiImageError("failed", "OPENAI_IMAGE_FAILED:unknown", "unknown");
      }
      if (attempts === 1 && isRetryable(error.failure)) {
        const wait = openAiClientTiming.jitterMs();
        if (canStart(wait)) {
          await openAiClientTiming.sleep(wait);
          continue;
        }
      }
      const mapped = toImageError(error.failure);
      log("error", { errorKind: mapped.detailKind });
      throw mapped;
    }
  }
}
