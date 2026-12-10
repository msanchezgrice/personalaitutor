import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COUNTS_SNAPSHOT, clearTitleCountOverlay, getTitleCount } from "@aitutor/shared";

const db = vi.hoisted(() => ({
  rows: [] as Record<string, unknown>[],
  error: null as null | { message: string },
  throwOnFrom: false,
  reads: 0,
  gate: null as null | Promise<void>,
}));

vi.mock("@/lib/supabase-admin", () => ({
  getSupabaseAdminClient: () => {
    if (db.throwOnFrom) throw new Error("SUPABASE_ENV_MISSING");
    return {
      from() {
        const builder = {
          select: () => builder,
          order: () => builder,
          async range(from: number, to: number) {
            db.reads += 1;
            if (db.gate) await db.gate;
            if (db.error) return { data: null, error: db.error };
            return { data: db.rows.slice(from, to + 1), error: null };
          },
        };
        return builder;
      },
    };
  },
}));

import { ensureLiveTitleCounts, getPreviousTitleCounts, resetLiveTitleCountsCache } from "@/lib/career-catalog/live-counts";

const TITLE = "Account Executive";

function stubStoreEnv() {
  vi.stubEnv("PERSISTENCE_MODE", "supabase");
  vi.stubEnv("SUPABASE_URL", "https://db.example.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-for-tests");
}

beforeEach(() => {
  db.rows = [];
  db.error = null;
  db.throwOnFrom = false;
  db.reads = 0;
  db.gate = null;
  resetLiveTitleCountsCache();
  clearTitleCountOverlay();
});

afterEach(() => {
  vi.unstubAllEnvs();
  resetLiveTitleCountsCache();
  clearTitleCountOverlay();
});

describe("ensureLiveTitleCounts", () => {
  it("returns the snapshot without I/O when Supabase env is absent (memory mode)", async () => {
    vi.stubEnv("PERSISTENCE_MODE", "memory");
    expect(await ensureLiveTitleCounts()).toEqual({ source: "snapshot", applied: 0 });
    expect(db.reads).toBe(0);
    expect(getTitleCount(TITLE)).toEqual({ count: COUNTS_SNAPSHOT.counts[TITLE], checkedAt: COUNTS_SNAPSHOT.checkedAt });
  });

  it("applies the newest row per title over the snapshot", async () => {
    stubStoreEnv();
    db.rows = [
      { title: TITLE, counted_on: "2026-12-12", postings_30d: 9001, source: "hirebase via treg", rank: 1 },
      { title: TITLE, counted_on: "2026-12-05", postings_30d: 8000, source: "hirebase via treg", rank: 2 },
    ];
    expect(await ensureLiveTitleCounts()).toEqual({ source: "database", applied: 1 });
    expect(getTitleCount(TITLE)).toEqual({ count: 9001, checkedAt: "2026-12-12" });
  });

  it("caches the load for a day", async () => {
    stubStoreEnv();
    db.rows = [{ title: TITLE, counted_on: "2026-12-12", postings_30d: 9001, source: "s", rank: 1 }];
    await ensureLiveTitleCounts();
    await ensureLiveTitleCounts();
    await getPreviousTitleCounts();
    expect(db.reads).toBe(1);
  });

  it("shares one in-flight load between concurrent callers", async () => {
    stubStoreEnv();
    db.rows = [{ title: TITLE, counted_on: "2026-12-12", postings_30d: 9001, source: "s", rank: 1 }];
    let release!: () => void;
    db.gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const pending = [ensureLiveTitleCounts(), ensureLiveTitleCounts(), getPreviousTitleCounts()];
    release();
    const [first, second] = await Promise.all(pending);
    expect(first).toEqual({ source: "database", applied: 1 });
    expect(second).toEqual(first);
    expect(db.reads).toBe(1);
  });

  it("survives a thrown error and keeps the snapshot", async () => {
    stubStoreEnv();
    db.throwOnFrom = true;
    expect(await ensureLiveTitleCounts()).toEqual({ source: "snapshot", applied: 0 });
    expect(getTitleCount(TITLE)?.checkedAt).toBe(COUNTS_SNAPSHOT.checkedAt);
  });

  it("survives a database error", async () => {
    stubStoreEnv();
    db.error = { message: "relation does not exist" };
    expect(await ensureLiveTitleCounts()).toEqual({ source: "snapshot", applied: 0 });
    expect(await getPreviousTitleCounts()).toEqual({});
  });

  it("keeps the snapshot when the table is empty", async () => {
    stubStoreEnv();
    expect(await ensureLiveTitleCounts()).toEqual({ source: "snapshot", applied: 0 });
    expect(getTitleCount(TITLE)?.count).toBe(COUNTS_SNAPSHOT.counts[TITLE]);
  });
});

describe("getPreviousTitleCounts", () => {
  it("is empty for titles counted on one date only", async () => {
    stubStoreEnv();
    db.rows = [{ title: TITLE, counted_on: "2026-12-12", postings_30d: 9001, source: "s", rank: 1 }];
    expect(await getPreviousTitleCounts()).toEqual({});
  });

  it("returns the row before the newest, keyed by the exact title", async () => {
    stubStoreEnv();
    db.rows = [
      { title: TITLE, counted_on: "2026-12-12", postings_30d: 9001, source: "s", rank: 1 },
      { title: TITLE, counted_on: "2026-12-05", postings_30d: 8000, source: "s", rank: 2 },
      { title: "Accountant", counted_on: "2026-12-11", postings_30d: 5000, source: "s", rank: 1 },
    ];
    expect(await getPreviousTitleCounts()).toEqual({ [TITLE]: { count: 8000, checkedAt: "2026-12-05" } });
  });

  it("returns empty without Supabase env", async () => {
    vi.stubEnv("PERSISTENCE_MODE", "memory");
    expect(await getPreviousTitleCounts()).toEqual({});
  });
});
