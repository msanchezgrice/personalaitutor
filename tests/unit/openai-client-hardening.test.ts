import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  OPENAI_DEFAULT_MODELS,
  aiDeadlineFor,
  callOpenAiResponses,
  callOpenAiResponsesDetailed,
  openAiClientTiming,
  parseOpenAiTimeoutEnv,
  parseRetryAfterMs,
  resolveOpenAiFastModel,
  resolveOpenAiModel,
  resolveOpenAiModelForTier,
  resolveOpenAiWritingModel,
  resetTemperatureMemoForTests,
  streamOpenAiResponses,
} from "@aitutor/shared";

type FetchInit = { body: string; signal?: AbortSignal };

function okResponse(text: string, extra: Record<string, unknown> = {}) {
  return new Response(JSON.stringify({ output_text: text, ...extra }), { status: 200, headers: { "content-type": "application/json" } });
}

function errorResponse(status: number, body: string, headers: Record<string, string> = {}) {
  return new Response(body, { status, headers });
}

/** A fetch that never answers until its signal aborts, like a hung upstream. */
function hangingFetch(_url: string, init: FetchInit) {
  return new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener("abort", () => reject(Object.assign(new Error("This operation was aborted"), { name: "AbortError" })));
  });
}

function sentBodies(fetchMock: ReturnType<typeof vi.fn>) {
  return fetchMock.mock.calls.map((call) => JSON.parse((call[1] as FetchInit).body) as Record<string, unknown>);
}

const SECRET_PROMPT = "PROMPT-TEXT-that-must-never-be-logged";

// Which models refused `temperature` is remembered per process; start every test without it.
beforeEach(() => resetTemperatureMemoForTests());

describe("model tiers", () => {
  afterEach(() => vi.unstubAllEnvs());

  test("defaults are unchanged when no env is set", () => {
    vi.stubEnv("OPENAI_MODEL", "");
    vi.stubEnv("OPENAI_WRITING_MODEL", "");
    vi.stubEnv("OPENAI_FAST_MODEL", "");
    expect(OPENAI_DEFAULT_MODELS).toEqual({ writing: "gpt-4.1", everyday: "gpt-4.1-mini" });
    expect(resolveOpenAiModel()).toBe("gpt-4.1-mini");
    expect(resolveOpenAiWritingModel()).toBe("gpt-4.1");
    expect(resolveOpenAiFastModel()).toBe("gpt-4.1-mini");
  });

  test("each tier reads its own env; background falls back to the everyday model", () => {
    vi.stubEnv("OPENAI_MODEL", "everyday-x");
    vi.stubEnv("OPENAI_WRITING_MODEL", "writing-x");
    vi.stubEnv("OPENAI_FAST_MODEL", "");
    expect(resolveOpenAiModelForTier("everyday")).toBe("everyday-x");
    expect(resolveOpenAiModelForTier("writing")).toBe("writing-x");
    expect(resolveOpenAiModelForTier("background")).toBe("everyday-x");
    vi.stubEnv("OPENAI_FAST_MODEL", "fast-x");
    expect(resolveOpenAiModelForTier("background")).toBe("fast-x");
  });

  test("parses OPENAI_TIMEOUT_MS and Retry-After safely", () => {
    expect(parseOpenAiTimeoutEnv("30000")).toBe(30000);
    for (const bad of [undefined, "", "abc", "-5", "1.5", "10", "99999999"]) expect(parseOpenAiTimeoutEnv(bad)).toBeNull();
    expect(parseRetryAfterMs("2")).toBe(2000);
    expect(parseRetryAfterMs("120")).toBe(5000);
    expect(parseRetryAfterMs("soon")).toBeNull();
    expect(parseRetryAfterMs(null)).toBeNull();
  });
});

describe("callOpenAiResponses hardening", () => {
  const sleeps: number[] = [];
  let logs: string[] = [];
  const originalSleep = openAiClientTiming.sleep;

  beforeEach(() => {
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    vi.stubEnv("OPENAI_MODEL", "");
    vi.stubEnv("OPENAI_WRITING_MODEL", "");
    vi.stubEnv("OPENAI_FAST_MODEL", "");
    vi.stubEnv("OPENAI_FALLBACK_MODEL", "");
    vi.stubEnv("OPENAI_TIMEOUT_MS", "");
    sleeps.length = 0;
    openAiClientTiming.sleep = async (ms: number) => {
      sleeps.push(ms);
    };
    logs = [];
    vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
      logs.push(args.map(String).join(" "));
    });
  });

  afterEach(() => {
    openAiClientTiming.sleep = originalSleep;
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  function aiLogs() {
    return logs.filter((line) => line.startsWith("[ai] ")).map((line) => JSON.parse(line.slice(5)) as Record<string, unknown>);
  }

  test("a timeout is retried once and the retry's answer is returned", async () => {
    let calls = 0;
    const fetchMock = vi.fn((url: string, init: FetchInit) => {
      calls += 1;
      return calls === 1 ? hangingFetch(url, init) : Promise.resolve(okResponse("second try"));
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await callOpenAiResponsesDetailed({ prompt: SECRET_PROMPT, timeoutMs: 20, feature: "test" });
    expect(result.text).toBe("second try");
    expect(result.attempts).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sleeps).toHaveLength(1);
    expect(aiLogs()).toEqual([expect.objectContaining({ outcome: "ok", attempts: 2, fallbackUsed: false, feature: "test" })]);
  });

  test("two timeouts fail with a timeout error after one retry", async () => {
    const fetchMock = vi.fn(hangingFetch);
    vi.stubGlobal("fetch", fetchMock);
    await expect(callOpenAiResponses({ prompt: "x", timeoutMs: 15 })).rejects.toThrow(/^OPENAI_RESPONSE_FAILED:timeout:/);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(aiLogs()[0]).toMatchObject({ outcome: "error", errorKind: "timeout", attempts: 2 });
  });

  test("a 429 waits for Retry-After, then retries", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(429, "rate limited", { "retry-after": "2" }))
      .mockResolvedValueOnce(okResponse("after the wait"));
    vi.stubGlobal("fetch", fetchMock);

    expect(await callOpenAiResponses({ prompt: "x" })).toBe("after the wait");
    expect(sleeps).toEqual([2000]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test("a network error and a 5xx are retried once, then fail with the provider's status", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce(okResponse("fine"));
    vi.stubGlobal("fetch", fetchMock);
    expect(await callOpenAiResponses({ prompt: "x" })).toBe("fine");

    const failing = vi.fn(async () => errorResponse(503, "unavailable"));
    vi.stubGlobal("fetch", failing);
    await expect(callOpenAiResponses({ prompt: "x" })).rejects.toThrow("OPENAI_RESPONSE_FAILED:503:unavailable");
    expect(failing).toHaveBeenCalledTimes(2);
  });

  test("a cut-off 200 body is retried once, then fails with the usual error prefix", async () => {
    const cutOff = () => new Response('{"output_text": "half an ans', { status: 200, headers: { "content-type": "application/json" } });
    const fetchMock = vi.fn().mockResolvedValueOnce(cutOff()).mockResolvedValueOnce(okResponse("whole answer"));
    vi.stubGlobal("fetch", fetchMock);
    expect(await callOpenAiResponses({ prompt: "x" })).toBe("whole answer");
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const alwaysCutOff = vi.fn(async () => cutOff());
    vi.stubGlobal("fetch", alwaysCutOff);
    await expect(callOpenAiResponses({ prompt: "x" })).rejects.toThrow(/^OPENAI_RESPONSE_FAILED:/);
    expect(alwaysCutOff).toHaveBeenCalledTimes(2);
  });

  test("a 400 is not retried", async () => {
    const fetchMock = vi.fn(async () => errorResponse(400, "bad request: missing input"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(callOpenAiResponses({ prompt: "x" })).rejects.toThrow("OPENAI_RESPONSE_FAILED:400:bad request: missing input");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sleeps).toEqual([]);
  });

  test("a model that rejects temperature is asked again without it", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        errorResponse(400, JSON.stringify({ error: { message: "Unsupported parameter: 'temperature' is not supported with this model.", param: "temperature" } })),
      )
      .mockResolvedValueOnce(okResponse("no temperature needed"));
    vi.stubGlobal("fetch", fetchMock);

    expect(await callOpenAiResponses({ prompt: "x", temperature: 0.4 })).toBe("no temperature needed");
    const [first, second] = sentBodies(fetchMock);
    expect(first.temperature).toBe(0.4);
    expect(second).not.toHaveProperty("temperature");
  });

  test("the fallback model answers when configured and the primary keeps failing", async () => {
    vi.stubEnv("OPENAI_FALLBACK_MODEL", "fallback-model");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(500, "boom"))
      .mockResolvedValueOnce(errorResponse(502, "boom again"))
      .mockResolvedValueOnce(okResponse("from the fallback", { model: "fallback-model-2026-01-01", usage: { input_tokens: 12, output_tokens: 7 } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await callOpenAiResponsesDetailed({ prompt: "x", feature: "fallback-test" });
    expect(result).toMatchObject({
      text: "from the fallback",
      model: "fallback-model",
      responseModel: "fallback-model-2026-01-01",
      fallbackUsed: true,
      attempts: 3,
      inputTokens: 12,
      outputTokens: 7,
    });
    expect(sentBodies(fetchMock).map((body) => body.model)).toEqual(["gpt-4.1-mini", "gpt-4.1-mini", "fallback-model"]);
    expect(aiLogs()[0]).toMatchObject({ model: "fallback-model", fallbackUsed: true, inputTokens: 12, outputTokens: 7, outcome: "ok" });
  });

  test("a model-not-found 404 goes straight to the fallback", async () => {
    vi.stubEnv("OPENAI_FALLBACK_MODEL", "fallback-model");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(404, "The model `gpt-next` does not exist"))
      .mockResolvedValueOnce(okResponse("fallback answer"));
    vi.stubGlobal("fetch", fetchMock);
    const result = await callOpenAiResponsesDetailed({ prompt: "x", model: "gpt-next" });
    expect(result.model).toBe("fallback-model");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test("no fallback when OPENAI_FALLBACK_MODEL is unset", async () => {
    const fetchMock = vi.fn(async () => errorResponse(500, "boom"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(callOpenAiResponses({ prompt: "x" })).rejects.toThrow("OPENAI_RESPONSE_FAILED:500:boom");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sentBodies(fetchMock).every((body) => body.model === "gpt-4.1-mini")).toBe(true);
    expect(aiLogs()[0]).toMatchObject({ fallbackUsed: false, outcome: "error", errorKind: "http_500" });
  });

  test("no fallback on a plain 400 or a 429, even when configured", async () => {
    vi.stubEnv("OPENAI_FALLBACK_MODEL", "fallback-model");
    const badRequest = vi.fn(async () => errorResponse(400, "bad input"));
    vi.stubGlobal("fetch", badRequest);
    await expect(callOpenAiResponses({ prompt: "x" })).rejects.toThrow("OPENAI_RESPONSE_FAILED:400");
    expect(badRequest).toHaveBeenCalledTimes(1);

    const limited = vi.fn(async () => errorResponse(429, "slow down"));
    vi.stubGlobal("fetch", limited);
    await expect(callOpenAiResponses({ prompt: "x" })).rejects.toThrow("OPENAI_RESPONSE_FAILED:429");
    expect(sentBodies(limited).every((body) => body.model === "gpt-4.1-mini")).toBe(true);
  });

  test("returns the answering model and the tier's model and timeout", async () => {
    vi.stubEnv("OPENAI_WRITING_MODEL", "writer-1");
    const fetchMock = vi.fn(async () => okResponse("copy"));
    vi.stubGlobal("fetch", fetchMock);
    const result = await callOpenAiResponsesDetailed({ prompt: "x", tier: "writing" });
    expect(result.model).toBe("writer-1");
    expect(result.tier).toBe("writing");
    expect(sentBodies(fetchMock)[0].model).toBe("writer-1");

    // A call that names the writing model without a tier is treated as writing.
    const named = await callOpenAiResponsesDetailed({ prompt: "x", model: "writer-1" });
    expect(named.tier).toBe("writing");
  });

  test("the log line carries metadata only: no prompt, no output, no key", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => okResponse("SECRET-OUTPUT-text", { usage: { input_tokens: 3, output_tokens: 4 } })));
    await callOpenAiResponses({ prompt: SECRET_PROMPT, feature: "privacy-test", tier: "background" });
    const lines = logs.filter((line) => line.startsWith("[ai] "));
    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toContain(SECRET_PROMPT);
    expect(lines[0]).not.toContain("SECRET-OUTPUT");
    expect(lines[0]).not.toContain("test-key");
    expect(aiLogs()[0]).toEqual({
      tier: "background",
      model: "gpt-4.1-mini",
      feature: "privacy-test",
      durationMs: expect.any(Number),
      inputTokens: 3,
      outputTokens: 4,
      attempts: 1,
      fallbackUsed: false,
      outcome: "ok",
    });
  });

  test("a missing key still fails before anything is sent", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(callOpenAiResponses({ prompt: "x" })).rejects.toThrow("OPENAI_API_KEY_MISSING");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("an overall deadline", () => {
  const originalTiming = { ...openAiClientTiming };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    vi.stubEnv("OPENAI_MODEL", "");
    vi.stubEnv("OPENAI_FALLBACK_MODEL", "");
    vi.stubEnv("OPENAI_TIMEOUT_MS", "");
    openAiClientTiming.jitterMs = () => 500;
    vi.spyOn(console, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    Object.assign(openAiClientTiming, originalTiming);
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  /** Runs the call, advancing the fake clock until it settles; returns the error and the time it took. */
  async function settle(promise: Promise<unknown>) {
    const started = Date.now();
    let outcome: { error: unknown } | { value: unknown } | null = null;
    promise.then(
      (value) => (outcome = { value }),
      (error) => (outcome = { error }),
    );
    while (!outcome) await vi.advanceTimersByTimeAsync(100);
    return { outcome: outcome as { error?: unknown; value?: unknown }, elapsedMs: Date.now() - started };
  }

  test("aiDeadlineFor keeps a margin before the route's limit", () => {
    expect(aiDeadlineFor(120, { now: 1_000 })).toBe(1_000 + 120_000 - 9_000);
    expect(aiDeadlineFor(300, { now: 0, marginMs: 30_000 })).toBe(270_000);
  });

  test("the deadline shortens the second attempt", async () => {
    const fetchMock = vi.fn(hangingFetch);
    vi.stubGlobal("fetch", fetchMock);
    // 15 s per attempt, 30 s overall: the retry gets only the 14.5 s left after the wait.
    const { outcome, elapsedMs } = await settle(
      callOpenAiResponses({ prompt: "x", timeoutMs: 15_000, deadlineAt: Date.now() + 30_000 }),
    );
    expect(String(outcome.error)).toContain("OPENAI_RESPONSE_FAILED:timeout");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(elapsedMs).toBeLessThanOrEqual(30_000);
    expect(elapsedMs).toBeGreaterThanOrEqual(29_900);
  });

  test("no retry starts when too little time is left", async () => {
    const fetchMock = vi.fn(async () => errorResponse(500, "boom"));
    vi.stubGlobal("fetch", fetchMock);
    // 8.3 s left, minus the 0.5 s wait, is under the 8 s minimum: the 500 is the answer.
    const { outcome } = await settle(callOpenAiResponses({ prompt: "x", deadlineAt: Date.now() + 8_300 }));
    expect(String(outcome.error)).toContain("OPENAI_RESPONSE_FAILED:500:boom");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("no fallback attempt starts when too little time is left", async () => {
    vi.stubEnv("OPENAI_FALLBACK_MODEL", "fallback-model");
    const fetchMock = vi.fn(hangingFetch);
    vi.stubGlobal("fetch", fetchMock);
    const { outcome, elapsedMs } = await settle(callOpenAiResponses({ prompt: "x", timeoutMs: 10_000, totalBudgetMs: 25_000 }));
    expect(String(outcome.error)).toContain("OPENAI_RESPONSE_FAILED:timeout");
    // Two primary attempts (10 s, then 10 s); 4.5 s left is too little for the fallback.
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(elapsedMs).toBeLessThanOrEqual(25_000);
  });

  test("a call that starts with less than the minimum left sends nothing and throws the timeout error", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(callOpenAiResponses({ prompt: "x", deadlineAt: Date.now() + 5_000 })).rejects.toThrow(/^OPENAI_RESPONSE_FAILED:timeout:/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});


describe("models that do not take a temperature setting", () => {
  const REFUSAL = JSON.stringify({ error: { message: "Unsupported parameter: 'temperature' is not supported with this model.", param: "temperature" } });

  function sse(events: Array<Record<string, unknown>>) {
    const body = events.map((event) => `event: ${String(event.type)}\ndata: ${JSON.stringify(event)}\n\n`).join("");
    return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
  }

  beforeEach(() => {
    resetTemperatureMemoForTests();
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    vi.stubEnv("OPENAI_FALLBACK_MODEL", "");
    vi.spyOn(console, "info").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetTemperatureMemoForTests();
  });

  test("after one refusal, later calls to that model leave temperature out from the start", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(400, REFUSAL))
      .mockResolvedValueOnce(okResponse("first"))
      .mockResolvedValueOnce(okResponse("second"))
      .mockResolvedValueOnce(okResponse("other model"));
    vi.stubGlobal("fetch", fetchMock);

    expect(await callOpenAiResponses({ prompt: "x", model: "reasoner", temperature: 0.4 })).toBe("first");
    expect(await callOpenAiResponses({ prompt: "x", model: "reasoner", temperature: 0.4 })).toBe("second");
    expect(await callOpenAiResponses({ prompt: "x", model: "classic", temperature: 0.4 })).toBe("other model");

    const bodies = sentBodies(fetchMock);
    expect(bodies).toHaveLength(4);
    expect(bodies[0].temperature).toBe(0.4);
    expect(bodies[1]).not.toHaveProperty("temperature");
    expect(bodies[2]).not.toHaveProperty("temperature");
    // Another model is not affected.
    expect(bodies[3].temperature).toBe(0.4);
  });

  test("a chat stream refused over temperature is sent again without it, and the reply still streams", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(400, REFUSAL))
      .mockResolvedValueOnce(
        sse([
          { type: "response.output_text.delta", delta: "Hel" },
          { type: "response.output_text.delta", delta: "lo" },
          { type: "response.completed", response: { usage: { input_tokens: 3, output_tokens: 2 } } },
        ]),
      )
      .mockResolvedValueOnce(
        sse([
          { type: "response.output_text.delta", delta: "Again" },
          { type: "response.completed", response: { usage: { input_tokens: 3, output_tokens: 1 } } },
        ]),
      );
    vi.stubGlobal("fetch", fetchMock);

    let text = "";
    for await (const delta of streamOpenAiResponses({ prompt: "x", model: "reasoner-stream", temperature: 0.6 })) text += delta;
    expect(text).toBe("Hello");

    text = "";
    for await (const delta of streamOpenAiResponses({ prompt: "x", model: "reasoner-stream", temperature: 0.6 })) text += delta;
    expect(text).toBe("Again");

    const bodies = sentBodies(fetchMock);
    expect(bodies).toHaveLength(3);
    expect(bodies[0].temperature).toBe(0.6);
    expect(bodies[1]).not.toHaveProperty("temperature");
    expect(bodies[2]).not.toHaveProperty("temperature");
  });

  test("a fallback model that refuses temperature is asked once more without it", async () => {
    vi.stubEnv("OPENAI_FALLBACK_MODEL", "fallback-reasoner");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(404, JSON.stringify({ error: { message: "The model does not exist." } })))
      .mockResolvedValueOnce(errorResponse(400, REFUSAL))
      .mockResolvedValueOnce(okResponse("from the fallback"));
    vi.stubGlobal("fetch", fetchMock);

    const result = await callOpenAiResponsesDetailed({ prompt: "x", model: "gone-model", temperature: 0.4 });
    expect(result.text).toBe("from the fallback");
    expect(result.model).toBe("fallback-reasoner");
    const bodies = sentBodies(fetchMock);
    expect(bodies.map((body) => body.model)).toEqual(["gone-model", "fallback-reasoner", "fallback-reasoner"]);
    expect(bodies[1].temperature).toBe(0.4);
    expect(bodies[2]).not.toHaveProperty("temperature");
  });

  test("two chat streams that start together both recover when the model refuses temperature", async () => {
    // Both requests go out with temperature before either refusal comes back.
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(400, REFUSAL))
      .mockResolvedValueOnce(errorResponse(400, REFUSAL))
      .mockImplementation(async () =>
        sse([
          { type: "response.output_text.delta", delta: "ok" },
          { type: "response.completed", response: { usage: { input_tokens: 1, output_tokens: 1 } } },
        ]),
      );
    vi.stubGlobal("fetch", fetchMock);
    const read = async () => {
      let text = "";
      for await (const delta of streamOpenAiResponses({ prompt: "x", model: "reasoner-race", temperature: 0.6 })) text += delta;
      return text;
    };
    expect(await Promise.all([read(), read()])).toEqual(["ok", "ok"]);
    const bodies = sentBodies(fetchMock);
    expect(bodies).toHaveLength(4);
    expect(bodies.filter((body) => "temperature" in body)).toHaveLength(2);
  });

  test("a chat stream refused for another reason is not sent again", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(errorResponse(400, JSON.stringify({ error: { message: "Invalid prompt." } })));
    vi.stubGlobal("fetch", fetchMock);
    const read = async () => {
      for await (const _ of streamOpenAiResponses({ prompt: "x", model: "plain-stream" })) void _;
    };
    await expect(read()).rejects.toThrow(/OPENAI_RESPONSE_FAILED:400/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
