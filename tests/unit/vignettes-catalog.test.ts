import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { VIGNETTES, getVignetteBySlug, listVignetteIndustries, toVignettePublic, toVignetteSummary } from "../../apps/web/lib/vignettes/catalog";
import { evaluateVignetteHeuristic, referenceText } from "../../apps/web/lib/vignettes/evaluate";
import { VIGNETTE_DIFFICULTIES } from "../../apps/web/lib/vignettes/types";

const ROOT = path.resolve(__dirname, "../..");

const EXPECTED_TITLES = [
  "Hospital Shift Call-Out Crisis",
  "Commercial Underwriting AI Exception Audit",
  "Retail Shrink & Labor Anomaly Triage",
  "Municipal Stormwater Permit Pre-Screen",
  "Fraud Alert False-Positive Queue Overload",
  "Federal Disaster Grant Eligibility Audit",
  "Industrial Maintenance Failure Triage",
  "Executive AI Automation Business Case",
];

const WEAK_ANSWER =
  "The AI draft looks mostly fine to me. I would double check it and maybe ask my manager. We should use AI carefully and make sure it is accurate and helpful for the business. I think the team will benefit from this tool and it will save time overall for everyone involved going forward.";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

describe("vignette catalog", () => {
  test("ships the eight required non-tech workplace vignettes with unique slugs", () => {
    expect(VIGNETTES.map((vignette) => vignette.title)).toEqual(EXPECTED_TITLES);
    const slugs = VIGNETTES.map((vignette) => vignette.slug);
    expect(new Set(slugs).size).toBe(8);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    expect(getVignetteBySlug(slugs[3]!)?.title).toBe(EXPECTED_TITLES[3]);
    expect(getVignetteBySlug("nope")).toBeNull();
  });

  test("covers every difficulty level and at least five industries", () => {
    const levels = new Set(VIGNETTES.map((vignette) => vignette.difficulty));
    for (const level of VIGNETTE_DIFFICULTIES) expect(levels.has(level)).toBe(true);
    expect(listVignetteIndustries().length).toBeGreaterThanOrEqual(5);
    expect(listVignetteIndustries().some((industry) => /tech|software|saas/i.test(industry))).toBe(false);
  });

  test("every vignette is complete: brief, artifact, AI draft, clues, 3+ flaws, signals and reference", () => {
    for (const vignette of VIGNETTES) {
      expect(vignette.brief.deliverables.length, vignette.slug).toBeGreaterThanOrEqual(3);
      expect(vignette.artifact.tables.length + vignette.artifact.excerpts.length, vignette.slug).toBeGreaterThan(0);
      expect(vignette.artifact.aiDraft.lines.length, vignette.slug).toBeGreaterThanOrEqual(3);
      expect(vignette.clues.length, vignette.slug).toBeGreaterThanOrEqual(3);
      expect(vignette.flaws.length, vignette.slug).toBeGreaterThanOrEqual(3);
      expect(vignette.promptSignals.length, vignette.slug).toBeGreaterThanOrEqual(3);
      expect(vignette.humanSignals.length, vignette.slug).toBeGreaterThanOrEqual(3);
      expect(vignette.businessSignals.length, vignette.slug).toBeGreaterThanOrEqual(3);
      expect(vignette.reference.flaws.length, vignette.slug).toBeGreaterThanOrEqual(3);
      expect(vignette.reference.promptOrRule.length, vignette.slug).toBeGreaterThan(200);
      for (const table of vignette.artifact.tables) {
        for (const row of table.rows) expect(row.length, `${vignette.slug}: ${table.caption}`).toBe(table.columns.length);
      }
      const ids = vignette.flaws.map((flaw) => flaw.id);
      expect(new Set(ids).size, vignette.slug).toBe(ids.length);
    }
  });

  test("the public projection hides the answer key and reference solution", () => {
    for (const vignette of VIGNETTES) {
      const shipped = JSON.stringify(toVignettePublic(vignette));
      for (const key of ["flaws", "promptSignals", "humanSignals", "businessSignals", "reference"]) {
        expect(shipped).not.toContain(`"${key}"`);
      }
      expect(shipped).not.toContain(vignette.reference.businessSummary.slice(0, 60));
      expect(Object.keys(toVignetteSummary(vignette)).sort()).toEqual(["difficulty", "industry", "minutes", "role", "skills", "slug", "summary", "title"]);
    }
  });

  test("no personal names of the site owner in any vignette surface", () => {
    const files = [
      ...walk(path.join(ROOT, "apps/web/lib/vignettes")),
      ...walk(path.join(ROOT, "apps/web/components/vignettes")),
      ...walk(path.join(ROOT, "apps/web/app/vignettes")),
      ...walk(path.join(ROOT, "apps/web/app/api/vignettes")),
    ];
    expect(files.length).toBeGreaterThan(5);
    for (const file of files) expect(readFileSync(file, "utf8"), file).not.toMatch(/sanchez|miguel/i);
  });
});

describe("vignette rubric calibration (deterministic grader)", () => {
  test("each reference solution is achievable: it scores 85+ and catches every planted flaw", () => {
    for (const vignette of VIGNETTES) {
      const result = evaluateVignetteHeuristic(vignette, referenceText(vignette), { ignoreReferenceOverlap: true });
      expect(result.total, vignette.slug).toBeGreaterThanOrEqual(85);
      expect(result.flawsCaught.sort(), vignette.slug).toEqual(vignette.flaws.map((flaw) => flaw.id).sort());
    }
  });

  test("a pasted reference solution is capped", () => {
    for (const vignette of VIGNETTES) {
      const result = evaluateVignetteHeuristic(vignette, referenceText(vignette));
      expect(result.total, vignette.slug).toBeLessThanOrEqual(25);
      expect(result.notes.join(" ")).toMatch(/reference solution/);
    }
  });

  test("a vague answer scores low on every vignette", () => {
    for (const vignette of VIGNETTES) {
      const result = evaluateVignetteHeuristic(vignette, WEAK_ANSWER);
      expect(result.total, vignette.slug).toBeLessThan(25);
      expect(result.flawsCaught, vignette.slug).toEqual([]);
    }
  });
});
