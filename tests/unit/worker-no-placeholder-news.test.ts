import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

/**
 * The worker used to replace every shared news row (learner_profile_id null)
 * with three made-up stories whenever none was newer than its interval, and
 * a failed guard read did it every minute. Real news comes from the web app's
 * /api/scheduler/news-refresh; the worker must never write shared news.
 */

const workerSource = readFileSync(path.resolve(process.cwd(), "apps/worker/src/index.ts"), "utf8");

describe("worker never writes placeholder or shared news (finding 6)", () => {
  test("the placeholder story titles are gone from the worker", () => {
    expect(workerSource).not.toContain("Model capability leap");
    expect(workerSource).not.toContain("Tooling shift: agent-first automation");
    expect(workerSource).not.toContain("Labor market trend: AI-assisted execution proof");
  });

  test("the worker never deletes shared news rows and never inserts news rows", () => {
    // No delete on news_insights at all, and in particular not the shared rows.
    expect(workerSource).not.toMatch(/from\("news_insights"\)\s*\.delete\(\)/);
    expect(workerSource).not.toMatch(/\.delete\(\)\s*\.is\("learner_profile_id",\s*null\)/);
    expect(workerSource).not.toMatch(/from\("news_insights"\)\s*\.(insert|upsert|update)\(/);
  });

  test("the scheduler loop no longer runs a news refresh and its interval setting is gone", () => {
    const schedulers = workerSource.slice(workerSource.indexOf("async function runSchedulers"));
    expect(schedulers.slice(0, schedulers.indexOf("\n}\n"))).not.toContain("refreshRelevantNews");
    expect(workerSource).not.toContain("refreshRelevantNews");
    expect(workerSource).not.toContain("NEWS_REFRESH_MIN_INTERVAL_MS");
    expect(workerSource).not.toContain("newsRefreshMinIntervalMs");
  });
});
