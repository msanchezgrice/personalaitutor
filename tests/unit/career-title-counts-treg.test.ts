import { afterEach, describe, expect, it, vi } from "vitest";
import { countMany, countPostings } from "@/lib/career-catalog/treg";

const TOKEN = "test-token-not-real";

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("countPostings", () => {
  it("posts the count body with the token header to the hirebase count endpoint", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ cost: 1234 }));
    const result = await countPostings("Data Analyst", { fetchImpl, token: TOKEN });

    expect(result).toEqual({ ok: true, title: "Data Analyst", count: 1234 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://treg.to/call/hirebase.jobs.search.count");
    expect(init.method).toBe("POST");
    const headers = new Headers(init.headers);
    expect(headers.get("content-type")).toBe("application/json");
    expect(headers.get("x-treg-token")).toBe(TOKEN);
    expect(JSON.parse(String(init.body))).toEqual({
      job_titles: ["Data Analyst"],
      geo_locations: [{ country: "United States" }],
      days_ago: 30,
      limit: 0,
    });
  });

  it("reads TREG_TOKEN and TREG_BASE_URL from the environment", async () => {
    vi.stubEnv("TREG_TOKEN", TOKEN);
    vi.stubEnv("TREG_BASE_URL", "https://treg.example.test/");
    const fetchImpl = vi.fn(async () => jsonResponse({ cost: 0 }));
    const result = await countPostings("Prompt Engineer", { fetchImpl });
    expect(result).toEqual({ ok: true, title: "Prompt Engineer", count: 0 });
    expect(fetchImpl.mock.calls[0]?.[0]).toBe("https://treg.example.test/call/hirebase.jobs.search.count");
  });

  it("is a typed failure without a token and never calls the provider", async () => {
    vi.stubEnv("TREG_TOKEN", "");
    const fetchImpl = vi.fn();
    const result = await countPostings("Data Analyst", { fetchImpl });
    expect(result).toMatchObject({ ok: false, reason: "token_missing" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    ["missing cost", { total: 5 }],
    ["non-integer cost", { cost: 12.5 }],
    ["negative cost", { cost: -1 }],
    ["string cost", { cost: "40" }],
    ["null cost", { cost: null }],
  ])("treats %s as a failure, not a zero", async (_label, body) => {
    const fetchImpl = vi.fn(async () => jsonResponse(body));
    const result = await countPostings("Data Analyst", { fetchImpl, token: TOKEN });
    expect(result.ok).toBe(false);
    expect(result).toMatchObject({ reason: "bad_response" });
    expect(result).not.toHaveProperty("count");
  });

  it("treats a non-JSON body as a failure", async () => {
    const fetchImpl = vi.fn(async () => new Response("<html>oops</html>", { status: 200 }));
    const result = await countPostings("Data Analyst", { fetchImpl, token: TOKEN });
    expect(result).toMatchObject({ ok: false, reason: "bad_response" });
  });

  it.each([400, 401, 422, 500, 503])("treats HTTP %i as a failure without retrying", async (status) => {
    const fetchImpl = vi.fn(async () => jsonResponse({ cost: 99 }, status));
    const sleep = vi.fn(async () => {});
    const result = await countPostings("Data Analyst", { fetchImpl, token: TOKEN, sleep });
    expect(result).toMatchObject({ ok: false, reason: "http_error", status });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("treats a network error as a failure", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    const result = await countPostings("Data Analyst", { fetchImpl, token: TOKEN });
    expect(result).toMatchObject({ ok: false, reason: "network_error" });
  });

  it("backs off on 429 (Retry-After first, then exponential) and succeeds on retry", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: "slow down" }, 429, { "retry-after": "2" }))
      .mockResolvedValueOnce(jsonResponse({ error: "slow down" }, 429))
      .mockResolvedValueOnce(jsonResponse({ cost: 77 }));
    const sleep = vi.fn(async () => {});
    const result = await countPostings("Data Analyst", { fetchImpl, token: TOKEN, sleep });
    expect(result).toEqual({ ok: true, title: "Data Analyst", count: 77 });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls.map((call) => call[0])).toEqual([2000, 2000]);
  });

  it("gives up after 3 retries on persistent 429", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({}, 429));
    const sleep = vi.fn(async () => {});
    const result = await countPostings("Data Analyst", { fetchImpl, token: TOKEN, sleep });
    expect(result).toMatchObject({ ok: false, reason: "rate_limited", status: 429 });
    expect(fetchImpl).toHaveBeenCalledTimes(4);
    expect(sleep).toHaveBeenCalledTimes(3);
  });

  it("never puts the token in a failure message", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ error: `bad token ${TOKEN}` }, 401));
    const result = await countPostings("Data Analyst", { fetchImpl, token: TOKEN });
    expect(JSON.stringify(result)).not.toContain(TOKEN);
  });
});

describe("countMany", () => {
  function fakeClock() {
    let now = 1_000_000;
    return {
      now: () => now,
      sleep: vi.fn(async (ms: number) => {
        now += ms;
      }),
      advance: (ms: number) => {
        now += ms;
      },
    };
  }

  it("paces requests under the provider limit", async () => {
    const clock = fakeClock();
    const starts: number[] = [];
    const fetchImpl = vi.fn(async () => {
      starts.push(clock.now());
      clock.advance(50);
      return jsonResponse({ cost: 10 });
    });
    const titles = Array.from({ length: 130 }, (_, index) => `Title ${index}`);
    const { results, notAttempted } = await countMany(titles, {
      fetchImpl,
      token: TOKEN,
      perMinute: 60,
      now: clock.now,
      sleep: clock.sleep,
    });
    expect(results).toHaveLength(130);
    expect(notAttempted).toEqual([]);
    for (let index = 1; index < starts.length; index += 1) {
      expect(starts[index]! - starts[index - 1]!).toBeGreaterThanOrEqual(1000);
    }
    // No 60-second window holds more than 60 requests (provider allows 100).
    for (let index = 0; index < starts.length; index += 1) {
      const inWindow = starts.filter((t) => t >= starts[index]! && t < starts[index]! + 60_000).length;
      expect(inWindow).toBeLessThanOrEqual(60);
    }
  });

  it("never exceeds 90 per minute even when asked for more", async () => {
    const clock = fakeClock();
    const starts: number[] = [];
    const fetchImpl = vi.fn(async () => {
      starts.push(clock.now());
      return jsonResponse({ cost: 1 });
    });
    await countMany(
      Array.from({ length: 20 }, (_, index) => `T${index}`),
      { fetchImpl, token: TOKEN, perMinute: 500, now: clock.now, sleep: clock.sleep },
    );
    for (let index = 1; index < starts.length; index += 1) {
      expect(starts[index]! - starts[index - 1]!).toBeGreaterThanOrEqual(60_000 / 90 - 1);
    }
  });

  it("stops early when the time budget is nearly used and reports the rest", async () => {
    const clock = fakeClock();
    const fetchImpl = vi.fn(async () => jsonResponse({ cost: 3 }));
    const titles = Array.from({ length: 100 }, (_, index) => `Title ${index}`);
    const { results, notAttempted } = await countMany(titles, {
      fetchImpl,
      token: TOKEN,
      perMinute: 60,
      budgetMs: 30_000,
      reserveMs: 5_000,
      now: clock.now,
      sleep: clock.sleep,
    });
    expect(results.length).toBeGreaterThan(0);
    expect(results.length).toBeLessThan(100);
    expect(results.length + notAttempted.length).toBe(100);
    expect(notAttempted[0]).toBe(`Title ${results.length}`);
  });

  it("keeps failures in the results alongside successes", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ cost: 5 }))
      .mockResolvedValueOnce(jsonResponse({}, 500))
      .mockResolvedValueOnce(jsonResponse({ cost: 0 }));
    const clock = fakeClock();
    const { results } = await countMany(["A", "B", "C"], { fetchImpl, token: TOKEN, now: clock.now, sleep: clock.sleep });
    expect(results.map((result) => result.ok)).toEqual([true, false, true]);
  });
});
