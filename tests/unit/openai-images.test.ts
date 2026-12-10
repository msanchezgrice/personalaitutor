import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  OPENAI_IMAGE_DEFAULT_MODEL,
  OpenAiImageError,
  generateImage,
  openAiClientTiming,
  resolveOpenAiImageModel,
  resolveOpenAiImageQuality,
  sniffImageMimeType,
} from "@aitutor/shared";

/** The Images API client: request shape, error mapping, timeout + one retry, and the log line. */

type FetchInit = { body: string; signal?: AbortSignal };

const SECRET_PROMPT = "PROMPT-TEXT-that-must-never-be-logged";
/** "RIFF....WEBPVP8 " : the first bytes of a WebP file. */
const WEBP_BYTES = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0x10, 0, 0, 0]), Buffer.from("WEBPVP8 "), Buffer.alloc(16, 7)]);

function okImage(extra: Record<string, unknown> = {}) {
  return new Response(JSON.stringify({ data: [{ b64_json: WEBP_BYTES.toString("base64") }], ...extra }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function apiError(status: number, error: Record<string, unknown>) {
  return new Response(JSON.stringify({ error }), { status, headers: { "content-type": "application/json" } });
}

function hangingFetch(_url: string, init: FetchInit) {
  return new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener("abort", () => reject(Object.assign(new Error("This operation was aborted"), { name: "AbortError" })));
  });
}

function aiLogLines(spy: ReturnType<typeof vi.spyOn>) {
  return spy.mock.calls.map((call: unknown[]) => String(call[0])).filter((line: string) => line.startsWith("[ai] "));
}

let logSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY", "sk-test-image");
  vi.stubEnv("OPENAI_IMAGE_MODEL", "");
  vi.stubEnv("OPENAI_IMAGE_QUALITY", "");
  vi.spyOn(openAiClientTiming, "sleep").mockResolvedValue(undefined);
  logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("settings", () => {
  test("model and quality come from env with safe defaults", () => {
    expect(resolveOpenAiImageModel()).toBe(OPENAI_IMAGE_DEFAULT_MODEL);
    expect(OPENAI_IMAGE_DEFAULT_MODEL).toBe("gpt-image-2.6-sunburst");
    expect(resolveOpenAiImageQuality()).toBe("medium");
    vi.stubEnv("OPENAI_IMAGE_MODEL", "gpt-image-2.6-flare");
    vi.stubEnv("OPENAI_IMAGE_QUALITY", "HIGH");
    expect(resolveOpenAiImageModel()).toBe("gpt-image-2.6-flare");
    expect(resolveOpenAiImageQuality()).toBe("high");
    vi.stubEnv("OPENAI_IMAGE_QUALITY", "ultra");
    expect(resolveOpenAiImageQuality()).toBe("medium");
  });

  test("sniffs the real image type from the bytes", () => {
    expect(sniffImageMimeType(WEBP_BYTES)).toBe("image/webp");
    expect(sniffImageMimeType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffImageMimeType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImageMimeType(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
  });
});

describe("generateImage", () => {
  test("success: posts to the Images API and returns the bytes, type and model", async () => {
    const fetchMock = vi.fn(async () => okImage({ usage: { input_tokens: 51, output_tokens: 1056 } }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await generateImage({ prompt: SECRET_PROMPT, size: "1536x1024", feature: "site-image-cover" });

    expect(result.mimeType).toBe("image/webp");
    expect(result.model).toBe("gpt-image-2.6-sunburst");
    expect(Buffer.compare(result.bytes, WEBP_BYTES)).toBe(0);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, FetchInit & { headers: Record<string, string> }];
    expect(url).toBe("https://api.openai.com/v1/images/generations");
    expect(init.headers.authorization).toBe("Bearer sk-test-image");
    expect(JSON.parse(init.body)).toEqual({
      model: "gpt-image-2.6-sunburst",
      prompt: SECRET_PROMPT,
      size: "1536x1024",
      quality: "medium",
      output_format: "webp",
      output_compression: 85,
      moderation: "auto",
      n: 1,
    });

    const lines = aiLogLines(logSpy);
    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0]!.slice(5));
    expect(entry).toMatchObject({ tier: "image", model: "gpt-image-2.6-sunburst", feature: "site-image-cover", attempts: 1, outcome: "ok", inputTokens: 51, outputTokens: 1056 });
    expect(typeof entry.durationMs).toBe("number");
    expect(lines[0]).not.toContain(SECRET_PROMPT);
  });

  test("a refused prompt becomes the moderation error, with no retry", async () => {
    const fetchMock = vi.fn(async () => apiError(400, { code: "moderation_blocked", message: "Your request was rejected by the safety system." }));
    vi.stubGlobal("fetch", fetchMock);
    const error = await generateImage({ prompt: SECRET_PROMPT, size: "1536x1024", feature: "t" }).catch((e) => e);
    expect(error).toBeInstanceOf(OpenAiImageError);
    expect(error.kind).toBe("moderation");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const line = aiLogLines(logSpy)[0]!;
    expect(JSON.parse(line.slice(5))).toMatchObject({ outcome: "error", errorKind: "http_400:moderation_blocked", attempts: 1 });
    expect(line).not.toContain(SECRET_PROMPT);
  });

  test("organisation not verified (403) becomes not_enabled, with no retry", async () => {
    const fetchMock = vi.fn(async () => apiError(403, { message: "Your organization must be verified to use the model gpt-image-2.6-sunburst." }));
    vi.stubGlobal("fetch", fetchMock);
    const error = await generateImage({ prompt: "p", size: "1536x1024", feature: "t" }).catch((e) => e);
    expect(error.kind).toBe("not_enabled");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("a 400 that mentions verification is not_enabled too; other 4xx are failed without retry", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => apiError(400, { message: "Organization verification required." })));
    expect((await generateImage({ prompt: "p", size: "1024x1024", feature: "t" }).catch((e) => e)).kind).toBe("not_enabled");
    const fetchMock = vi.fn(async () => apiError(429, { message: "Rate limit" }));
    vi.stubGlobal("fetch", fetchMock);
    expect((await generateImage({ prompt: "p", size: "1024x1024", feature: "t" }).catch((e) => e)).kind).toBe("failed");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("a refused key or a quota error that mentions verifying is not reported as 'not enabled'", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => apiError(401, { message: "Incorrect API key provided. Verify your key at the dashboard." })));
    expect((await generateImage({ prompt: "p", size: "1024x1024", feature: "t" }).catch((e) => e)).kind).toBe("config");
    vi.stubGlobal("fetch", vi.fn(async () => apiError(429, { message: "Quota exceeded. Please verify your billing details." })));
    expect((await generateImage({ prompt: "p", size: "1024x1024", feature: "t" }).catch((e) => e)).kind).toBe("failed");
  });

  test("a timeout is retried once, then succeeds", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockImplementationOnce(hangingFetch).mockImplementationOnce(async () => okImage());
    vi.stubGlobal("fetch", fetchMock);
    const pending = generateImage({ prompt: "p", size: "1536x1024", feature: "t" });
    await vi.advanceTimersByTimeAsync(150_000);
    const result = await pending;
    expect(result.mimeType).toBe("image/webp");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(aiLogLines(logSpy)[0]!.slice(5))).toMatchObject({ outcome: "ok", attempts: 2 });
  });

  test("a 5xx is retried once; a second failure is a plain failed error", async () => {
    const fetchMock = vi.fn(async () => apiError(502, { message: "bad gateway" }));
    vi.stubGlobal("fetch", fetchMock);
    const error = await generateImage({ prompt: "p", size: "1536x1024", feature: "t" }).catch((e) => e);
    expect(error.kind).toBe("failed");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(aiLogLines(logSpy)).toHaveLength(1);
  });

  test("no retry when the request deadline leaves no room", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    vi.stubGlobal("fetch", fetchMock);
    const error = await generateImage({ prompt: "p", size: "1536x1024", feature: "t", deadlineAt: Date.now() + 8_100 }).catch((e) => e);
    expect(error.kind).toBe("failed");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("no key: a config error and nothing is sent", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const error = await generateImage({ prompt: SECRET_PROMPT, size: "1536x1024", feature: "t" }).catch((e) => e);
    expect(error).toBeInstanceOf(OpenAiImageError);
    expect(error.kind).toBe("config");
    expect(error.message).toBe("OPENAI_API_KEY_MISSING");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("an answer that is not an image file is a failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ data: [{ b64_json: Buffer.from("<svg/>").toString("base64") }] }), { status: 200 })));
    const error = await generateImage({ prompt: "p", size: "1536x1024", feature: "t" }).catch((e) => e);
    expect(error.kind).toBe("failed");
  });
});
