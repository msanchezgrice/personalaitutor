import { beforeEach, describe, expect, test, vi } from "vitest";
import { VOICE_MODEL_MAX_SAMPLES, VOICE_MODEL_SAMPLE_MAX_CHARS } from "@aitutor/shared";
import { chunkSampleText, prepareVoiceSampleFile, VOICE_MODEL_SAMPLE_MIN_CHARS } from "../../apps/web/lib/voice-model/samples";

const { mockGetAuthSeed, mockRequireBilling, mockLatestMap } = vi.hoisted(() => ({
  mockGetAuthSeed: vi.fn(),
  mockRequireBilling: vi.fn(),
  mockLatestMap: vi.fn(),
}));

class MockNextRequest extends Request {
  nextUrl: URL;
  constructor(input: string, init?: RequestInit) {
    super(input, init);
    this.nextUrl = new URL(input);
  }
}

vi.mock("next/server", () => ({ NextRequest: MockNextRequest }), { virtual: true });
vi.mock("@/lib/auth", () => ({ getAuthSeed: mockGetAuthSeed }));
vi.mock("@/lib/billing-access", () => ({
  billingSeedFromAuthSeed: (seed: unknown) => seed ?? undefined,
  requireBillingAccess: mockRequireBilling,
}));
vi.mock("@/lib/runtime", () => ({ runtimeFindUserByHandle: vi.fn(), runtimeGetBillingSubscription: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ captureAnalyticsEvent: vi.fn() }));
vi.mock("@/lib/career-map/store", () => ({ getLatestCareerMapForProfile: mockLatestMap }));

import { POST as createPost } from "../../apps/web/app/api/voice-models/route";
import { POST as uploadPost } from "../../apps/web/app/api/voice-models/[id]/samples/upload/route";
import { listVoiceModelSamples, resetVoiceModelStateForTests } from "../../apps/web/lib/voice-model/store";
import { resetResumeExtractRateLimitForTests } from "../../apps/web/lib/career-map/extract-rate-limit";

const params = <T extends Record<string, string>>(value: T) => ({ params: Promise.resolve(value) });

const sentence = (index: number) => `Sentence ${index} of my launch brief explains what changes for players this season.`;
const paragraph = (from: number, count: number) => Array.from({ length: count }, (_, i) => sentence(from + i)).join(" ");

function uploadRequest(id: string, file: File | null) {
  const form = new FormData();
  if (file) form.append("file", file);
  return new MockNextRequest(`http://localhost/api/voice-models/${id}/samples/upload`, { method: "POST", body: form }) as never;
}

async function createModel() {
  const response = await createPost(
    new MockNextRequest("http://localhost/api/voice-models", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Maya Voice v1", purpose: "game launch announcements", sampleType: "launch briefs" }),
    }) as never,
  );
  expect(response.status).toBe(200);
  return (await response.json()).model as { id: string };
}

beforeEach(() => {
  resetVoiceModelStateForTests();
  resetResumeExtractRateLimitForTests();
  mockRequireBilling.mockReset();
  mockRequireBilling.mockImplementation(async () => ({ ok: true, billing: { profile: { id: "learner-a", handle: "maya", published: true } } }));
  mockLatestMap.mockReset();
  mockLatestMap.mockResolvedValue(null);
  mockGetAuthSeed.mockResolvedValue({ userId: "user-a", email: "user-a@example.com" });
});

describe("splitting long text into samples", () => {
  test("text that fits is one piece", () => {
    expect(chunkSampleText("  One short sample.  ", 100)).toEqual(["One short sample."]);
    expect(chunkSampleText("   ", 100)).toEqual([]);
  });

  test("long text splits between paragraphs, then sentences, with every word kept in order", () => {
    const text = [paragraph(0, 30), paragraph(30, 30), paragraph(60, 70)].join("\n\n");
    const chunks = chunkSampleText(text, VOICE_MODEL_SAMPLE_MAX_CHARS, VOICE_MODEL_SAMPLE_MIN_CHARS);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(VOICE_MODEL_SAMPLE_MAX_CHARS);
      expect(chunk.length).toBeGreaterThanOrEqual(VOICE_MODEL_SAMPLE_MIN_CHARS);
    }
    const words = (value: string) => value.split(/\s+/).filter(Boolean).join(" ");
    expect(words(chunks.join(" "))).toBe(words(text));
  });

  test("a split never leaves a scrap shorter than the minimum", () => {
    for (const repeats of [211, 212, 230]) {
      const text = `${"Long sentence word ".repeat(repeats).trim()}. Tail.`;
      const chunks = chunkSampleText(text, VOICE_MODEL_SAMPLE_MAX_CHARS, VOICE_MODEL_SAMPLE_MIN_CHARS);
      expect(chunks.length).toBe(2);
      expect(chunks.every((chunk) => chunk.length >= VOICE_MODEL_SAMPLE_MIN_CHARS && chunk.length <= VOICE_MODEL_SAMPLE_MAX_CHARS)).toBe(true);
    }
  });

  test("a file's samples are named after it and must fit the model", () => {
    const long = [paragraph(0, 30), paragraph(30, 30), paragraph(60, 30)].join("\n\n");
    const ok = prepareVoiceSampleFile({ text: long, fileName: "C:\\docs\\briefs.docx", existingCount: 0 });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.samples.length).toBeGreaterThan(1);
      expect(ok.samples[0]!.title).toBe(`briefs.docx (part 1 of ${ok.samples.length})`);
    }
    const full = prepareVoiceSampleFile({ text: long, fileName: "briefs.docx", existingCount: VOICE_MODEL_MAX_SAMPLES - 1 });
    expect(full.ok).toBe(false);
    if (!full.ok) {
      expect(full.code).toBe("VOICE_MODEL_SAMPLE_LIMIT");
      expect(full.message).toContain("there is room for 1");
    }
    const tiny = prepareVoiceSampleFile({ text: "Too short.", fileName: "a.txt", existingCount: 0 });
    expect(tiny.ok).toBe(false);
    if (!tiny.ok) expect(tiny.code).toBe("VOICE_MODEL_SAMPLE_TOO_SHORT");
  });
});

describe("extractResumeText budget", () => {
  test("the voice-sample route passes its own character budget to the extractor", async () => {
    const { readFileSync } = await import("node:fs");
    const extractor = readFileSync("apps/web/lib/career-map/resume-extract.ts", "utf8");
    expect(extractor).toContain("maxChars?: number");
    expect(extractor).toContain("extractPdfText(input.bytes, maxChars)");
    const route = readFileSync("apps/web/app/api/voice-models/[id]/samples/upload/route.ts", "utf8");
    expect(route).toContain("maxChars: FILE_TEXT_MAX_CHARS");
  });
});

describe("POST /api/voice-models/[id]/samples/upload", () => {
  test("a .txt file becomes one sample titled with the file name", async () => {
    const model = await createModel();
    const file = new File([paragraph(0, 3)], "launch-brief.txt", { type: "text/plain" });
    const response = await uploadPost(uploadRequest(model.id, file), params({ id: model.id }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.samples).toHaveLength(1);
    expect(body.samples[0].title).toBe("launch-brief.txt");
    expect(body.model.sampleCount).toBe(1);
    expect((await listVoiceModelSamples(model.id))[0]!.content).toBe(paragraph(0, 3));
  });

  test("a long .md file is split to fit the sample limit; --- lines separate samples", async () => {
    const model = await createModel();
    const text = `${paragraph(0, 4)}\n---\n${[paragraph(10, 30), paragraph(40, 30)].join("\n\n")}`;
    const response = await uploadPost(uploadRequest(model.id, new File([text], "briefs.md", { type: "text/markdown" })), params({ id: model.id }));
    expect(response.status).toBe(200);
    const samples = await listVoiceModelSamples(model.id);
    expect(samples.length).toBe(3);
    expect(samples.every((sample) => sample.content.length <= VOICE_MODEL_SAMPLE_MAX_CHARS)).toBe(true);
  });

  test("unsupported, empty and missing files get a clear error and add nothing", async () => {
    const model = await createModel();
    const csv = await uploadPost(uploadRequest(model.id, new File(["a,b,c"], "data.csv", { type: "text/csv" })), params({ id: model.id }));
    expect(csv.status).toBe(415);
    expect((await csv.json()).error.code).toBe("VOICE_MODEL_FILE_UNSUPPORTED");
    const empty = await uploadPost(uploadRequest(model.id, new File([""], "empty.txt", { type: "text/plain" })), params({ id: model.id }));
    expect(empty.status).toBe(422);
    expect((await empty.json()).error.code).toBe("VOICE_MODEL_FILE_NO_TEXT");
    const none = await uploadPost(uploadRequest(model.id, null), params({ id: model.id }));
    expect(none.status).toBe(400);
    expect(await listVoiceModelSamples(model.id)).toHaveLength(0);
  });

  test("a file over 4 MB is refused", async () => {
    const model = await createModel();
    const big = new File(["a".repeat(4 * 1024 * 1024 + 1)], "big.txt", { type: "text/plain" });
    const response = await uploadPost(uploadRequest(model.id, big), params({ id: model.id }));
    expect(response.status).toBe(413);
    expect((await response.json()).error.code).toBe("VOICE_MODEL_FILE_TOO_LARGE");
  });

  test("another learner's model answers 404", async () => {
    const model = await createModel();
    mockGetAuthSeed.mockResolvedValue({ userId: "user-b", email: "user-b@example.com" });
    mockRequireBilling.mockImplementation(async () => ({ ok: true, billing: { profile: { id: "learner-b", handle: "sam", published: true } } }));
    const response = await uploadPost(uploadRequest(model.id, new File([paragraph(0, 3)], "a.txt", { type: "text/plain" })), params({ id: model.id }));
    expect(response.status).toBe(404);
  });
});
