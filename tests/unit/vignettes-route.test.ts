import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

class MockNextRequest extends Request {
  nextUrl: URL;

  constructor(input: string, init?: RequestInit) {
    super(input, init);
    this.nextUrl = new URL(input);
  }
}

vi.mock("next/server", () => ({ NextRequest: MockNextRequest }), { virtual: true });

import { POST } from "../../apps/web/app/api/vignettes/evaluate/route";
import { VIGNETTE_AI_LIMIT, resetVignetteRateLimitForTests } from "../../apps/web/lib/vignettes/rate-limit";

type Json = Record<string, any>;

const ANSWER = `4 West has 30 patients and only 5 RNs, so it is 1:6 and breaks the 1:5 Title 22 ratio.
Okafor would work 24.5 hours straight, past the 16 hour cap in NS-114, and nobody recorded consent.
Reyes has no telemetry competency on file, so the float breaks NS-201.
New instruction: you must check the ratio for each unit and show a table; never schedule over 16 hours; escalate to the house supervisor if no compliant plan exists.
The house supervisor approves the grid and logs it. Agency booking is a human decision. It saved $2,900 by risking patient safety.`;

function post(body: unknown, headers: Record<string, string> = {}, ip = "198.51.100.7") {
  return POST(
    new MockNextRequest("http://localhost/api/vignettes/evaluate", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip, ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }) as never,
  );
}

function stubOpenAi(answer: object | string | Error) {
  const fetchMock = vi.fn(async () => {
    if (answer instanceof Error) throw answer;
    return {
      ok: true,
      status: 200,
      json: async () => ({ output_text: typeof answer === "string" ? answer : JSON.stringify(answer) }),
      text: async () => "",
    };
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const GOOD_AI = {
  scores: { flawDetection: 25, promptPrecision: 21, humanInLoop: 20, businessClarity: 19 },
  flawsCaught: ["ratio", "fatigue", "competency"],
  strengths: [{ dimension: "flawDetection", label: "Named all three violations.", quote: "Reyes has no telemetry competency on file" }],
  misses: [{ dimension: "businessClarity", label: "Say what the compliant fill is." }],
  summary: "Strong diagnosis. Add the compliant fill plan.",
};

beforeEach(() => {
  resetVignetteRateLimitForTests();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("POST /api/vignettes/evaluate", () => {
  test("without an LLM key it returns a heuristic scorecard, the flaw key and the reference", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    const fetchMock = stubOpenAi(GOOD_AI);
    const res = await post({ slug: "hospital-shift-call-out-crisis", response: ANSWER });
    expect(res.status).toBe(200);
    const data = (await res.json()) as Json;
    expect(data.ok).toBe(true);
    expect(data.evaluation.source).toBe("heuristic");
    expect(data.evaluation.total).toBeGreaterThan(60);
    expect(data.evaluation.notes[0]).toMatch(/built-in rubric grader/);
    expect(data.flaws).toHaveLength(3);
    expect(data.flaws.every((flaw: Json) => typeof flaw.caught === "boolean" && flaw.evidence && flaw.why)).toBe(true);
    expect(data.reference.promptOrRule).toMatch(/Mercy Valley/);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.headers.get("cache-control")).toMatch(/no-store/);
  });

  test("with a key it uses the AI grader and normalizes its answer", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    const fetchMock = stubOpenAi(GOOD_AI);
    const res = await post({ slug: "hospital-shift-call-out-crisis", response: ANSWER });
    const data = (await res.json()) as Json;
    expect(res.status).toBe(200);
    expect(data.evaluation.source).toBe("ai");
    expect(data.evaluation.total).toBe(85);
    expect(data.flaws.filter((flaw: Json) => flaw.caught)).toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sent = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(sent.input).toContain("LEARNER RESPONSE");
    expect(sent.input).toContain("Reyes has no telemetry competency");
  });

  test("falls back to the heuristic grader when the model fails or returns junk", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    stubOpenAi("this is not json");
    let data = (await (await post({ slug: "hospital-shift-call-out-crisis", response: ANSWER })).json()) as Json;
    expect(data.evaluation.source).toBe("heuristic");
    expect(data.evaluation.notes[0]).toMatch(/couldn't be read/);

    stubOpenAi(new Error("OPENAI_RESPONSE_FAILED:500:boom"));
    data = (await (await post({ slug: "hospital-shift-call-out-crisis", response: ANSWER })).json()) as Json;
    expect(data.evaluation.source).toBe("heuristic");
    expect(data.evaluation.notes[0]).toMatch(/busy/);
  });

  test("past the per-client AI limit it still scores, with the heuristic grader", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    const fetchMock = stubOpenAi(GOOD_AI);
    for (let index = 0; index < VIGNETTE_AI_LIMIT; index += 1) {
      await post({ slug: "hospital-shift-call-out-crisis", response: ANSWER });
    }
    const res = await post({ slug: "hospital-shift-call-out-crisis", response: ANSWER });
    const data = (await res.json()) as Json;
    expect(res.status).toBe(200);
    expect(data.evaluation.source).toBe("heuristic");
    expect(data.evaluation.notes[0]).toMatch(/a lot of evaluations/);
    expect(fetchMock).toHaveBeenCalledTimes(VIGNETTE_AI_LIMIT);
    // Another client is unaffected.
    const other = (await (await post({ slug: "hospital-shift-call-out-crisis", response: ANSWER }, {}, "203.0.113.99")).json()) as Json;
    expect(other.evaluation.source).toBe("ai");
  });

  test("rejects bad input", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    expect((await post({ slug: "does-not-exist", response: ANSWER })).status).toBe(404);
    const short = await post({ slug: "hospital-shift-call-out-crisis", response: "too short" });
    expect(short.status).toBe(400);
    expect(((await short.json()) as Json).error.message).toMatch(/Write a bit more/);
    expect((await post({ slug: "hospital-shift-call-out-crisis", response: "x".repeat(8001) })).status).toBe(400);
    expect((await post("{not json")).status).toBe(400);
    expect((await post({ slug: "hospital-shift-call-out-crisis", response: ANSWER }, { "content-type": "text/plain" })).status).toBe(415);
    expect((await post({ slug: "hospital-shift-call-out-crisis", response: ANSWER }, { "sec-fetch-site": "cross-site" })).status).toBe(415);
  });
});

describe("public access", () => {
  test("proxy allowlists the vignette pages and API for signed-out visitors", () => {
    const proxy = readFileSync(path.resolve(__dirname, "../../apps/web/proxy.ts"), "utf8");
    expect(proxy).toContain('"/vignettes(.*)"');
    expect(proxy).toContain('"/api/vignettes/(.*)"');
  });
});
