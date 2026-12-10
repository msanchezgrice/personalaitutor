import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { getFamily } from "@aitutor/shared";

const { store, mockEnsureCounts } = vi.hoisted(() => {
  const calls: string[] = [];
  const rows: Array<{ id: string; scope: string; ipHash: string }> = [];
  return {
    store: {
      calls,
      rows,
      record: vi.fn(async (input: { scope: string; ipHash: string; at: Date }) => {
        calls.push("record");
        const id = `row-${rows.length + 1}-${Math.random()}`;
        rows.push({ id, scope: input.scope, ipHash: input.ipHash });
        return id;
      }),
      count: vi.fn(async (input: { scope: string; ipHash?: string; sinceIso: string }) => {
        calls.push("count");
        return rows.filter((row) => row.scope === input.scope && (!input.ipHash || row.ipHash === input.ipHash)).length;
      }),
      oldest: vi.fn(async () => new Date().toISOString()),
      remove: vi.fn(async (id: string) => {
        calls.push("delete");
        const position = rows.findIndex((row) => row.id === id);
        if (position >= 0) rows.splice(position, 1);
      }),
    },
    mockEnsureCounts: vi.fn(async () => ({ source: "snapshot" })),
  };
});

class MockNextRequest extends Request {
  nextUrl: URL;
  constructor(input: string, init?: RequestInit) {
    super(input, init);
    this.nextUrl = new URL(input);
  }
}

vi.mock("next/server", () => ({ NextRequest: MockNextRequest }), { virtual: true });
vi.mock("@/lib/career-catalog/live-counts", () => ({ ensureLiveTitleCounts: mockEnsureCounts }));
vi.mock("@/lib/resume-updater/rate-limit-store", () => ({
  RESUME_UPDATER_RATE_SCOPE: "resume_updater",
  recordRateLimitAttempt: store.record,
  countRateLimitAttempts: store.count,
  oldestRateLimitAttemptAt: store.oldest,
  deleteRateLimitAttempt: store.remove,
}));

import { POST } from "../../apps/web/app/api/tools/resume-updater/route";
import { RESUME_UPDATER_DEFAULT_LIMITS } from "@/lib/resume-updater/rate-limit";
import { RESUME_UPDATER_NO_FAMILY_MESSAGE } from "@/lib/resume-updater/families";

const SUPPORT = getFamily("customer-support-specialist")!;
const ENTRY = SUPPORT.taskVocabulary[0]!;
const LINE_1 = "Answered customer calls and emails about orders";
const LINE_2 = "Kept notes on every customer call in the shared tracker";
const PRIVATE_MARKER = "Zanzibar-7731";

/** Every request names a posted title unless the test says otherwise, so the family is known. */
function post(body: Record<string, unknown>, headers: Record<string, string> = {}) {
  return POST(
    new MockNextRequest("http://localhost/api/tools/resume-updater", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9", ...headers },
      body: JSON.stringify({ title: "Customer Service Representative", ...body }),
    }) as never,
  );
}

function okResponse(text: string) {
  return new Response(JSON.stringify({ output_text: text }), { status: 200, headers: { "content-type": "application/json" } });
}

function mockModel(...answers: string[]) {
  const prompts: string[] = [];
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    prompts.push(JSON.parse(String(init.body)).input);
    const next = answers.shift();
    if (next === undefined) throw new Error("UNEXPECTED_FETCH");
    return okResponse(next);
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, prompts };
}

const goodAnswer = JSON.stringify({
  lines: [
    { line: 1, familyId: SUPPORT.id, postedAs: ENTRY.postedAs, updatedBullet: "Answered customer calls and emails about orders by phone and email", expectedTool: ENTRY.expectedTools[0] },
    { line: 2, noMatch: true },
  ],
});

describe("POST /api/tools/resume-updater", () => {
  let logSpies: Array<ReturnType<typeof vi.spyOn>>;

  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    vi.stubEnv("OPENAI_MODEL", "test-model");
    vi.clearAllMocks();
    vi.stubEnv("RESUME_UPDATER_LIMIT_BURST", "100");
    store.calls.length = 0;
    store.rows.length = 0;
    logSpies = (["log", "info", "warn", "error", "debug"] as const).map((method) => vi.spyOn(console, method).mockImplementation(() => undefined));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    for (const spy of logSpies) spy.mockRestore();
  });

  function loggedText(): string {
    return JSON.stringify(logSpies.flatMap((spy) => spy.mock.calls));
  }

  test("returns per-line results from one model call, with family, count label and catalog whatChanged", async () => {
    const { fetchMock, prompts } = mockModel(goodAnswer);
    const res = await post({ text: `${LINE_1}\n${LINE_2}`, title: "Customer Service Representative" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mockEnsureCounts).toHaveBeenCalled();
    expect(prompts[0]).toContain(LINE_1);
    expect(body.result.kind).toBe("result");
    expect(body.result.families[0]).toMatchObject({ id: SUPPORT.id, url: `/roles/${SUPPORT.id}` });
    const [first, second] = body.result.rows;
    expect(first).toMatchObject({ index: 1, original: LINE_1 });
    expect(first.match).toMatchObject({ postedAs: ENTRY.postedAs, expectedTool: ENTRY.expectedTools[0], whatChanged: ENTRY.whatChanged });
    expect(first.match.family).toMatchObject({ id: SUPPORT.id, url: `/roles/${SUPPORT.id}` });
    expect(second).toMatchObject({ index: 2, original: LINE_2, match: null });
  });

  test("13 lines are refused before any model call or rate-limit record", async () => {
    const { fetchMock } = mockModel(goodAnswer);
    const res = await post({ text: Array.from({ length: 13 }, (_, i) => `Answered customer call ${i}`).join("\n") });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("RESUME_UPDATER_TOO_MANY_LINES");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(store.record).not.toHaveBeenCalled();
  });

  test("nothing scores: a typed empty result, no model call, no run used", async () => {
    const { fetchMock } = mockModel(goodAnswer);
    const res = await post({ text: "Walked the dog", title: "" });
    expect(res.status).toBe(200);
    expect((await res.json()).result).toEqual({ kind: "no-family", message: RESUME_UPDATER_NO_FAMILY_MESSAGE, rows: [], families: [] });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(store.record).not.toHaveBeenCalled();
  });

  test("guard failures drop fields but never return a rewritten line that failed", async () => {
    const invented = "Led a team handling 500 customer calls with AI tools";
    mockModel(
      JSON.stringify({ lines: [{ line: 1, familyId: SUPPORT.id, postedAs: ENTRY.postedAs, updatedBullet: invented, expectedTool: "Kubernetes" }] }),
    );
    const res = await post({ text: LINE_1 });
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).not.toContain(invented);
    expect(text).not.toContain("Kubernetes");
    const body = JSON.parse(text);
    expect(body.result.rows[0].match).toMatchObject({ postedAs: ENTRY.postedAs, updatedBullet: null, expectedTool: ENTRY.expectedTools[0] });
  });

  test("postedAs outside the vocabulary is 'no clear match'", async () => {
    mockModel(JSON.stringify({ lines: [{ line: 1, familyId: SUPPORT.id, postedAs: "chief vibes officer", updatedBullet: LINE_1 }] }));
    const body = await (await post({ text: LINE_1 })).json();
    expect(body.result.rows[0].match).toBeNull();
  });

  test("invalid JSON is retried once, then a typed 502 with no content", async () => {
    const { fetchMock, prompts } = mockModel("not json", "still {not json");
    const res = await post({ text: LINE_1 });
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("RESUME_UPDATER_FAILED");
    expect(body.error.message).toMatch(/Try again/);
    expect(body.result).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(prompts[1]).toContain("could not be used");
  });

  test("invalid first answer, valid second answer succeeds", async () => {
    const { fetchMock } = mockModel("nope", goodAnswer);
    const res = await post({ text: `${LINE_1}\n${LINE_2}` });
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test("an upstream error is a 502 and its body is not echoed", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("upstream says secret-detail", { status: 500 })));
    const res = await post({ text: LINE_1 });
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain("secret-detail");
  });

  test("the rate limit records the attempt before counting, and returns 429 over the daily limit", async () => {
    const limit = RESUME_UPDATER_DEFAULT_LIMITS.day;
    for (let i = 0; i < limit; i += 1) {
      mockModel(goodAnswer);
      const res = await post({ text: `${LINE_1}\n${LINE_2}` });
      expect(res.status).toBe(200);
    }
    expect(store.calls[0]).toBe("record");
    expect(store.calls.indexOf("record")).toBeLessThan(store.calls.indexOf("count"));
    const { fetchMock } = mockModel(goodAnswer);
    const res = await post({ text: `${LINE_1}\n${LINE_2}` });
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.error.code).toBe("RESUME_UPDATER_RATE_LIMITED");
    expect(body.error.message).toMatch(/daily limit/);
    expect(res.headers.get("retry-after")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    // The refused attempt is removed again; the stored rows hold no résumé text.
    expect(store.rows).toHaveLength(limit);
    expect(JSON.stringify(store.record.mock.calls)).not.toContain("customer");
  });

  test("a different client is not limited by someone else's runs", async () => {
    vi.stubEnv("RESUME_UPDATER_LIMIT_DAY", "1");
    mockModel(goodAnswer);
    expect((await post({ text: LINE_1 })).status).toBe(200);
    mockModel(goodAnswer);
    expect((await post({ text: LINE_1 })).status).toBe(429);
    mockModel(goodAnswer);
    expect((await post({ text: LINE_1 }, { "x-forwarded-for": "198.51.100.4" })).status).toBe(200);
  });

  test("a store failure refuses the run (no model call without a limit)", async () => {
    store.record.mockRejectedValueOnce(new Error("db down"));
    const { fetchMock } = mockModel(goodAnswer);
    const res = await post({ text: LINE_1 });
    expect(res.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("cross-site or non-JSON requests are refused", async () => {
    const res = await POST(
      new MockNextRequest("http://localhost/api/tools/resume-updater", {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: JSON.stringify({ text: LINE_1 }),
      }) as never,
    );
    expect(res.status).toBe(415);
    const cross = await post({ text: LINE_1 }, { origin: "https://evil.example" });
    expect(cross.status).toBe(415);
  });

  test("résumé text never reaches a log, success or failure; the response echoes only the person's own lines", async () => {
    const line = `Answered customer calls and emails about orders ${PRIVATE_MARKER}`;
    mockModel(
      JSON.stringify({
        lines: [{ line: 1, familyId: SUPPORT.id, postedAs: ENTRY.postedAs, updatedBullet: `Handled customer calls and emails about orders ${PRIVATE_MARKER}` }],
      }),
    );
    const ok = await post({ text: line });
    const okText = await ok.text();
    // Echoed only as the original line and its faithful reword.
    expect(okText.split(PRIVATE_MARKER).length - 1).toBe(2);
    mockModel("bad", "bad again");
    const failed = await post({ text: line });
    expect(failed.status).toBe(502);
    expect(await failed.text()).not.toContain(PRIVATE_MARKER);
    expect(loggedText()).not.toContain(PRIVATE_MARKER);
    expect(loggedText()).not.toContain("Answered customer");
  });
});
