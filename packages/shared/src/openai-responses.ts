/**
 * Shared OpenAI Responses API plumbing. Originally extracted from
 * `apps/web/lib/runtime.ts` (`generateTutorReply` pattern) into
 * `apps/web/lib/openai-responses.ts`; moved here so the worker
 * (`apps/worker`) can run the exact same client for artifact content
 * generation. The web module re-exports this file behind a `server-only`
 * guard — new LLM features must use this client, never bespoke fetch code.
 *
 * Failure contract (no silent fallbacks):
 * - `OPENAI_API_KEY_MISSING` when the key is absent.
 * - `OPENAI_RESPONSE_FAILED:<status>:<detail>` on HTTP errors.
 * - `OPENAI_EMPTY_RESPONSE` when no output text is returned.
 */

export type OpenAiResponsesPayload = {
  output_text?: string;
  output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
};

export function resolveOpenAiModel() {
  return process.env.OPENAI_MODEL ?? "gpt-4.1-mini";
}

/**
 * Model for short rewriting jobs where wording quality matters and volume is
 * low (résumé line updates, proof site copy). The small default model tends
 * to hand lines back unchanged; this one rewrites them. Override with
 * OPENAI_WRITING_MODEL.
 */
export function resolveOpenAiWritingModel() {
  return process.env.OPENAI_WRITING_MODEL ?? "gpt-4.1";
}

export function extractOpenAiOutputText(data: OpenAiResponsesPayload) {
  const fromOutputText = typeof data.output_text === "string" ? data.output_text.trim() : "";
  if (fromOutputText) return fromOutputText;
  const firstText = data.output
    ?.flatMap((entry) => entry.content ?? [])
    .find((entry) => entry.type === "output_text" || entry.type === "text")?.text;
  return firstText?.trim() || "";
}

export async function callOpenAiResponses(input: {
  prompt: string;
  temperature?: number;
  model?: string;
  textFormat?: { type: string } & Record<string, unknown>;
  maxOutputTokens?: number;
}): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY_MISSING");
  }

  const model = input.model ?? resolveOpenAiModel();

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      input: input.prompt,
      temperature: input.temperature ?? 0.2,
      ...(input.textFormat ? { text: { format: input.textFormat } } : {}),
      ...(input.maxOutputTokens ? { max_output_tokens: input.maxOutputTokens } : {}),
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`OPENAI_RESPONSE_FAILED:${response.status}:${detail.slice(0, 200)}`);
  }

  const data = (await response.json()) as OpenAiResponsesPayload;
  const text = extractOpenAiOutputText(data);
  if (!text) {
    throw new Error("OPENAI_EMPTY_RESPONSE");
  }
  return text;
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
  maxOutputTokens?: number;
  signal?: AbortSignal;
}): AsyncGenerator<string, void, void> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY_MISSING");
  }

  const model = input.model ?? resolveOpenAiModel();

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
      temperature: input.temperature ?? 0.2,
      stream: true,
      ...(input.maxOutputTokens ? { max_output_tokens: input.maxOutputTokens } : {}),
    }),
    signal: input.signal,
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
