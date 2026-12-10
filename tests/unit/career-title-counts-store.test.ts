import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CAREER_ROLE_FAMILIES } from "@aitutor/shared";

class MockNextRequest extends Request {
  get nextUrl() {
    return new URL(this.url);
  }
}

vi.mock("next/server", () => ({
  NextRequest: MockNextRequest,
}));

type Call = { table: string; op: string; args: unknown[] };

const db = vi.hoisted(() => ({
  viewRows: [] as Record<string, unknown>[],
  readError: null as null | { message: string },
  writeError: null as null | { message: string },
  calls: [] as Call[],
  upserts: [] as { table: string; rows: Record<string, unknown>[]; options: unknown }[],
}));

vi.mock("@/lib/supabase-admin", () => ({
  getSupabaseAdminClient: () => ({
    from(table: string) {
      const builder = {
        select(...args: unknown[]) {
          db.calls.push({ table, op: "select", args });
          return builder;
        },
        order(...args: unknown[]) {
          db.calls.push({ table, op: "order", args });
          return builder;
        },
        async range(from: number, to: number) {
          db.calls.push({ table, op: "range", args: [from, to] });
          if (db.readError) return { data: null, error: db.readError };
          return { data: db.viewRows.slice(from, to + 1), error: null };
        },
        async upsert(rows: Record<string, unknown>[], options: unknown) {
          db.upserts.push({ table, rows, options });
          return { error: db.writeError };
        },
      };
      return builder;
    },
  }),
}));

import {
  catalogTitles,
  latestCountedOnByTitle,
  loadRecentTitleCounts,
  refreshCatalogTitleCounts,
  selectTitlesToRefresh,
} from "@/lib/career-catalog/counts-store";
import { GET, POST } from "@/app/api/scheduler/career-title-counts/route";

const TOKEN = "test-token-not-real";
const SECRET = "cron-secret-for-tests";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function cronRequest(path = "/api/scheduler/career-title-counts", secret: string | null = SECRET, method = "GET") {
  const headers: Record<string, string> = {};
  if (secret !== null) headers.authorization = `Bearer ${secret}`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new MockNextRequest(`https://example.test${path}`, { method, headers }) as any;
}

function stubStoreEnv() {
  vi.stubEnv("PERSISTENCE_MODE", "supabase");
  vi.stubEnv("SUPABASE_URL", "https://db.example.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-for-tests");
}

function fakeClock() {
  let now = 5_000_000;
  return {
    now: () => now,
    sleep: async (ms: number) => {
      now += ms;
    },
  };
}

beforeEach(() => {
  db.viewRows = [];
  db.readError = null;
  db.writeError = null;
  db.calls = [];
  db.upserts = [];
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("catalogTitles", () => {
  it("lists every headline and alsoPostedAs string once", () => {
    const titles = catalogTitles();
    const expected = new Set<string>();
    for (const family of CAREER_ROLE_FAMILIES) {
      for (const title of [family.headline, ...family.alsoPostedAs]) expected.add(title.toLowerCase().replace(/\s+/g, " ").trim());
    }
    expect(titles.length).toBe(expected.size);
    expect(new Set(titles.map((title) => title.toLowerCase())).size).toBe(titles.length);
    expect(titles).toContain(CAREER_ROLE_FAMILIES[0]!.headline);
  });
});

describe("selectTitlesToRefresh", () => {
  it("puts never-counted titles first, then oldest counted_on, ties in catalog order", () => {
    const titles = ["A", "B", "C", "D", "E"];
    const latest = new Map([
      ["a", "2026-12-05"],
      ["b", "2026-12-01"],
      ["d", "2026-12-01"],
    ]);
    expect(selectTitlesToRefresh(titles, latest, 10)).toEqual(["C", "E", "B", "D", "A"]);
    expect(selectTitlesToRefresh(titles, latest, 3)).toEqual(["C", "E", "B"]);
  });

  it("matches stored titles case- and spacing-insensitively", () => {
    const latest = latestCountedOnByTitle([
      { title: "data  analyst", countedOn: "2026-12-01", postings30d: 1, source: "x", rank: 1 },
      { title: "Data Analyst", countedOn: "2026-11-20", postings30d: 1, source: "x", rank: 2 },
    ]);
    expect(latest.get("data analyst")).toBe("2026-12-01");
    expect(selectTitlesToRefresh(["Data Analyst", "Nurse"], latest, 1)).toEqual(["Nurse"]);
  });
});

describe("loadRecentTitleCounts", () => {
  it("reads the recent view and drops malformed rows", async () => {
    stubStoreEnv();
    db.viewRows = [
      { title: "Data Analyst", counted_on: "2026-12-09", postings_30d: 900, source: "hirebase via treg", rank: 1 },
      { title: "Data Analyst", counted_on: "2026-12-02", postings_30d: 850, source: "hirebase via treg", rank: 2 },
      { title: "Broken", counted_on: "2026-12-09", postings_30d: -4, source: "x", rank: 1 },
    ];
    const rows = await loadRecentTitleCounts();
    expect(rows).toHaveLength(2);
    expect(db.calls.some((call) => call.table === "career_title_counts_recent" && call.op === "select")).toBe(true);
  });

  it("throws on a database error", async () => {
    db.readError = { message: "relation does not exist" };
    await expect(loadRecentTitleCounts()).rejects.toThrow(/TITLE_COUNTS_READ_FAILED/);
  });
});

describe("refreshCatalogTitleCounts", () => {
  it("does nothing without TREG_TOKEN", async () => {
    stubStoreEnv();
    vi.stubEnv("TREG_TOKEN", "");
    const fetchImpl = vi.fn();
    const summary = await refreshCatalogTitleCounts({ fetchImpl, titles: ["A"] });
    expect(summary).toEqual({ status: "skipped", reason: "TREG_TOKEN missing" });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(db.calls).toHaveLength(0);
  });

  it("counts the oldest titles, upserts today's rows idempotently and never writes failures", async () => {
    stubStoreEnv();
    vi.stubEnv("TREG_TOKEN", TOKEN);
    db.viewRows = [
      { title: "Old", counted_on: "2026-12-01", postings_30d: 40, source: "hirebase via treg", rank: 1 },
      { title: "Newer", counted_on: "2026-12-08", postings_30d: 40, source: "hirebase via treg", rank: 1 },
    ];
    const counts: Record<string, Response> = {
      Fresh: jsonResponse({ cost: 120 }),
      Broken: jsonResponse({ cost: 3.5 }),
      Old: jsonResponse({ cost: 0 }),
    };
    const seen: string[] = [];
    const fetchImpl = vi.fn(async (_url: string, init: RequestInit) => {
      const title = JSON.parse(String(init.body)).job_titles[0] as string;
      seen.push(title);
      return counts[title] ?? jsonResponse({}, 500);
    });
    const clock = fakeClock();
    const options = {
      fetchImpl,
      titles: ["Newer", "Old", "Fresh", "Broken"],
      batchSize: 3,
      today: new Date("2026-12-10T10:30:00Z"),
      now: clock.now,
      sleep: clock.sleep,
    };

    const summary = await refreshCatalogTitleCounts(options);

    expect(seen).toEqual(["Fresh", "Broken", "Old"]);
    expect(summary).toMatchObject({
      status: "done",
      countedOn: "2026-12-10",
      selected: 3,
      attempted: 3,
      written: 2,
      failed: 1,
      failures: [{ title: "Broken", reason: "bad_response" }],
      notAttempted: 0,
    });
    expect(db.upserts).toHaveLength(1);
    const first = db.upserts[0]!;
    expect(first.table).toBe("career_title_counts");
    expect(first.options).toEqual({ onConflict: "title,counted_on" });
    expect(first.rows).toEqual([
      { title: "Fresh", counted_on: "2026-12-10", postings_30d: 120, source: "hirebase via treg" },
      { title: "Old", counted_on: "2026-12-10", postings_30d: 0, source: "hirebase via treg" },
    ]);
    expect(JSON.stringify(summary)).not.toContain(TOKEN);

    // A second run the same day sends the same keys (title, counted_on): the upsert overwrites.
    counts.Fresh = jsonResponse({ cost: 120 });
    counts.Old = jsonResponse({ cost: 0 });
    counts.Broken = jsonResponse({ cost: 3.5 });
    await refreshCatalogTitleCounts(options);
    expect(db.upserts[1]!.rows).toEqual(first.rows);
  });

  it("throws when the database is not configured", async () => {
    vi.stubEnv("TREG_TOKEN", TOKEN);
    vi.stubEnv("PERSISTENCE_MODE", "memory");
    await expect(refreshCatalogTitleCounts({ titles: ["A"] })).rejects.toThrow(/TITLE_COUNTS_STORE_UNAVAILABLE/);
  });

  it("throws when the upsert fails", async () => {
    stubStoreEnv();
    vi.stubEnv("TREG_TOKEN", TOKEN);
    db.writeError = { message: "permission denied" };
    const clock = fakeClock();
    await expect(
      refreshCatalogTitleCounts({
        fetchImpl: async () => jsonResponse({ cost: 1 }),
        titles: ["A"],
        now: clock.now,
        sleep: clock.sleep,
      }),
    ).rejects.toThrow(/TITLE_COUNTS_WRITE_FAILED/);
  });
});

describe("GET/POST /api/scheduler/career-title-counts", () => {
  it("is registered as a daily Vercel cron that does not share a time with another cron", async () => {
    const { readFileSync } = await import("node:fs");
    const path = await import("node:path");
    const config = JSON.parse(readFileSync(path.resolve(__dirname, "../../apps/web/vercel.json"), "utf8")) as {
      crons: { path: string; schedule: string }[];
    };
    const entry = config.crons.find((cron) => cron.path === "/api/scheduler/career-title-counts");
    expect(entry?.schedule).toMatch(/^\d{1,2} \d{1,2} \* \* \*$/);
    expect(config.crons.filter((cron) => cron.schedule === entry?.schedule)).toHaveLength(1);
  });

  it("fails closed without CRON_SECRET", async () => {
    vi.stubEnv("CRON_SECRET", "");
    vi.stubEnv("TREG_TOKEN", TOKEN);
    const response = await GET(cronRequest());
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("CRON_SECRET_MISSING");
  });

  it("rejects a wrong secret with 401", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    const response = await GET(cronRequest(undefined, "wrong"));
    expect(response.status).toBe(401);
    const post = await POST(cronRequest(undefined, null, "POST"));
    expect(post.status).toBe(401);
  });

  it("skips with 200 when TREG_TOKEN is missing", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.stubEnv("TREG_TOKEN", "");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const response = await GET(cronRequest());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, skipped: "TREG_TOKEN missing" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns 503 when the database is not configured", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.stubEnv("TREG_TOKEN", TOKEN);
    vi.stubEnv("PERSISTENCE_MODE", "memory");
    const response = await GET(cronRequest());
    expect(response.status).toBe(503);
  });

  it("runs a refresh and reports attempted / written / failed without the token", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.stubEnv("TREG_TOKEN", TOKEN);
    stubStoreEnv();
    const fetchSpy = vi.fn(async () => jsonResponse({ cost: 321 }));
    vi.stubGlobal("fetch", fetchSpy);

    const response = await POST(cronRequest("/api/scheduler/career-title-counts?limit=1", SECRET, "POST"));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({ ok: true, attempted: 1, written: 1, failed: 0, failures: [], selected: 1 });
    expect(body.catalogTitles).toBe(catalogTitles().length);
    expect(JSON.stringify(body)).not.toContain(TOKEN);
    expect(db.upserts[0]!.rows[0]).toMatchObject({ title: catalogTitles()[0], postings_30d: 321, source: "hirebase via treg" });
  });
});
