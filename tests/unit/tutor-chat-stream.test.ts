import { afterEach, describe, expect, test, vi } from "vitest";
import { parseOpenAiStreamBuffer, streamOpenAiResponses } from "@aitutor/shared";
import { encodeTutorChatEvent, parseTutorChatEvents, tutorChatFailureCode } from "@/lib/tutor-chat/events";

/**
 * Streaming tutor replies (2026-12-09): the shared OpenAI client gained a
 * streaming variant (same provider and model resolution), and the chat route
 * sends NDJSON events the dashboard runtime reads as they arrive.
 */

function sseBody(chunks: string[]) {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

function sse(type: string, data: Record<string, unknown>) {
  return `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
}

async function collect(generator: AsyncGenerator<string, void, void>) {
  const parts: string[] = [];
  for await (const part of generator) parts.push(part);
  return parts;
}

describe("parseOpenAiStreamBuffer", () => {
  test("returns complete events and keeps the unfinished remainder", () => {
    const buffer = sse("response.output_text.delta", { delta: "Hel" }) + 'event: response.output_text.delta\ndata: {"type":"respo';
    const parsed = parseOpenAiStreamBuffer(buffer);
    expect(parsed.events).toHaveLength(1);
    expect(parsed.events[0].type).toBe("response.output_text.delta");
    expect(parsed.events[0].data?.delta).toBe("Hel");
    expect(parsed.rest).toContain('"type":"respo');
  });

  test("handles CRLF line endings", () => {
    const parsed = parseOpenAiStreamBuffer(sse("response.completed", {}).replace(/\n/g, "\r\n"));
    expect(parsed.events.map((event) => event.type)).toEqual(["response.completed"]);
  });
});

describe("streamOpenAiResponses", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  test("yields text deltas across chunk boundaries with the configured model", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    vi.stubEnv("OPENAI_MODEL", "gpt-test");
    const whole = sse("response.created", {}) + sse("response.output_text.delta", { delta: "Hi " }) + sse("response.output_text.delta", { delta: "there" }) + sse("response.completed", {});
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, body: sseBody([whole.slice(0, 37), whole.slice(37, 90), whole.slice(90)]) });
    vi.stubGlobal("fetch", fetchMock);

    expect(await collect(streamOpenAiResponses({ prompt: "hello" }))).toEqual(["Hi ", "there"]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/responses");
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body.stream).toBe(true);
    expect(body.model).toBe("gpt-test");
    expect(body.input).toBe("hello");
  });

  test("fails loudly without a key and never calls OpenAI", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(collect(streamOpenAiResponses({ prompt: "x" }))).rejects.toThrow("OPENAI_API_KEY_MISSING");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("an HTTP error, a failed stream and an empty stream all throw", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 429, text: async () => "slow down" }));
    await expect(collect(streamOpenAiResponses({ prompt: "x" }))).rejects.toThrow("OPENAI_RESPONSE_FAILED:429");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, status: 200, body: sseBody([sse("response.failed", { response: { error: { message: "overloaded" } } })]) }),
    );
    await expect(collect(streamOpenAiResponses({ prompt: "x" }))).rejects.toThrow("OPENAI_RESPONSE_FAILED:stream:overloaded");

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, body: sseBody([sse("response.completed", {})]) }));
    await expect(collect(streamOpenAiResponses({ prompt: "x" }))).rejects.toThrow("OPENAI_EMPTY_RESPONSE");
  });
});

describe("tutor chat NDJSON events", () => {
  test("round-trips through encode and parse, keeping a partial last line", () => {
    const decoder = new TextDecoder();
    const text =
      decoder.decode(encodeTutorChatEvent({ type: "meta", mode: "generic", moduleId: null })) +
      decoder.decode(encodeTutorChatEvent({ type: "delta", text: "Hello\nworld" })) +
      '{"type":"do';
    const parsed = parseTutorChatEvents(text);
    expect(parsed.events).toEqual([
      { type: "meta", mode: "generic", moduleId: null },
      { type: "delta", text: "Hello\nworld" },
    ]);
    expect(parsed.rest).toBe('{"type":"do');
  });

  test("maps provider failures to chat error codes", () => {
    expect(tutorChatFailureCode("OPENAI_API_KEY_MISSING")).toBe("OPENAI_CONFIG_MISSING");
    expect(tutorChatFailureCode("OPENAI_EMPTY_RESPONSE")).toBe("OPENAI_EMPTY_RESPONSE");
    expect(tutorChatFailureCode("OPENAI_RESPONSE_FAILED:500:boom")).toBe("OPENAI_CHAT_FAILED");
  });
});
