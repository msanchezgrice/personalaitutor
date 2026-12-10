import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { catalogTitles } from "@/lib/career-catalog/counts-store";
// @ts-ignore plain .mjs helper without type declarations
import * as lib from "../../scripts/career-catalog/lib.mjs";

const root = path.resolve(__dirname, "../..");

describe("scripts/career-catalog/lib.mjs", () => {
  it("parses the same catalog titles as the app (headline + alsoPostedAs)", () => {
    const fromScripts = new Set((lib.loadCatalogTitles() as string[]).map((title) => lib.titleKey(title)));
    const fromApp = new Set(catalogTitles().map((title) => lib.titleKey(title)));
    expect(fromScripts).toEqual(fromApp);
  });

  it("parses headline and alsoPostedAs literals and ignores comments", () => {
    const source = `
      // headline: "Not A Title"
      /* alsoPostedAs: ["Nope"] */
      { id: "x", headline: "AI Trainer", alsoPostedAs: ["Data Annotator", 'AI Tutor'], kind: "new" },
      { headline: 'Chef\\'s Assistant', alsoPostedAs: [] }
    `;
    expect(lib.parseFamilyTitles(source)).toEqual(["AI Trainer", "Data Annotator", "AI Tutor", "Chef's Assistant"]);
  });

  it("refuses to write when more than 5% of titles failed", () => {
    expect(lib.tooManyFailures(0, 700)).toBe(false);
    expect(lib.tooManyFailures(35, 700)).toBe(false);
    expect(lib.tooManyFailures(36, 700)).toBe(true);
    expect(lib.tooManyFailures(0, 0)).toBe(true);
  });

  it("builds a snapshot with sorted keys and the same shape", () => {
    const snapshot = lib.buildSnapshot({ checkedAt: "2026-12-11", source: "s", counts: { b: 2, a: 1, C: 3 } });
    expect(Object.keys(snapshot)).toEqual(["checkedAt", "source", "counts"]);
    expect(Object.keys(snapshot.counts)).toEqual(["a", "b", "C"]);
  });

  it("counts with the same request shape as the app and treats a bad cost as a failure", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ cost: 42 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ cost: "42" }), { status: 200 }));
    const ok = await lib.countPostings("Data Analyst", { token: "t", base: "https://treg.example.test", fetchImpl });
    expect(ok).toEqual({ ok: true, title: "Data Analyst", count: 42 });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe("https://treg.example.test/call/hirebase.jobs.search.count");
    expect(JSON.parse(init.body)).toEqual({
      job_titles: ["Data Analyst"],
      geo_locations: [{ country: "United States" }],
      days_ago: 30,
      limit: 0,
    });
    const bad = await lib.countPostings("Data Analyst", { token: "t", base: "https://treg.example.test", fetchImpl });
    expect(bad).toMatchObject({ ok: false, reason: "bad_response" });
  });

  it("normalises posted titles for the discovery tally", () => {
    expect(lib.normaliseDiscoveredTitle("Senior AI Solutions Engineer - Remote")).toBe("AI Solutions Engineer");
    expect(lib.normaliseDiscoveredTitle("Data Labeling Specialist II (Contract)")).toBe("Data Labeling Specialist");
    expect(lib.normaliseDiscoveredTitle("Agent Ops Lead | NYC")).toBe("Agent Ops Lead");
    expect(lib.normaliseDiscoveredTitle("  ")).toBeNull();
  });

  it("tallies titles not in the catalog by postings and distinct companies, de-duplicating jobs", () => {
    const jobs = [
      { _id: "1", job_title: "Agent Reliability Engineer", company_slug: "acme" },
      { _id: "1", job_title: "Agent Reliability Engineer", company_slug: "acme" },
      { _id: "2", job_title: "Senior Agent Reliability Engineer", company_slug: "globex" },
      { _id: "3", job_title: "Agent Reliability Engineer", company_slug: "acme" },
      { _id: "4", job_title: "Data Analyst", company_slug: "acme" },
    ];
    expect(lib.tallyJobs(jobs, ["Data Analyst"])).toEqual([{ title: "Agent Reliability Engineer", postings: 3, companies: 2 }]);
  });

  it("merges candidates without resetting an owner's status", () => {
    const existing = new Map([["Old One", { title: "Old One", first_seen: "2026-11-10", times_seen: 2, status: "rejected" }]]);
    const rows = lib.mergeCandidates(
      [
        { title: "Old One", postings: 5, companies: 3 },
        { title: "New One", postings: 4, companies: 2 },
      ],
      existing,
      "2026-12-10",
      "src",
    );
    expect(rows).toEqual([
      { title: "Old One", first_seen: "2026-11-10", last_seen: "2026-12-10", times_seen: 3, companies: 3, source: "src", status: "rejected" },
      { title: "New One", first_seen: "2026-12-10", last_seen: "2026-12-10", times_seen: 1, companies: 2, source: "src", status: "new" },
    ]);
  });

  it("caps results by both --max-results and --max-usd", () => {
    expect(lib.resultCap(500, 1)).toBe(500);
    expect(lib.resultCap(500, 0.3)).toBe(200);
    expect(lib.resultCap(500, 0)).toBe(0);
  });
});

describe("script entry points", () => {
  it("discover-titles --no-call prints the plan and spends nothing", () => {
    const output = execFileSync(process.execPath, [path.join(root, "scripts/career-catalog/discover-titles.mjs"), "--no-call", "--max-usd", "0.3"], {
      env: { PATH: process.env.PATH ?? "" },
      encoding: "utf8",
    });
    expect(output).toContain("cap: 200 jobs");
    expect(output).toContain("nothing spent");
  });

  it("refresh-counts exits non-zero without a token and leaves the snapshot alone", () => {
    const snapshotPath = path.join(root, "packages/shared/src/career-catalog/counts-snapshot.json");
    const before = readFileSync(snapshotPath, "utf8");
    let status = 0;
    try {
      execFileSync(process.execPath, [path.join(root, "scripts/career-catalog/refresh-counts.mjs"), "--dry-run"], {
        env: { PATH: process.env.PATH ?? "" },
        encoding: "utf8",
        stdio: "pipe",
      });
    } catch (error) {
      status = (error as { status: number }).status;
    }
    expect(status).toBe(1);
    expect(readFileSync(snapshotPath, "utf8")).toBe(before);
  });
});
