import { beforeEach, describe, expect, test, vi } from "vitest";
import React, { createElement } from "react";
// eslint-disable-next-line import/no-relative-packages -- matches existing test convention
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import {
  formatModelLabLoss,
  modelLabLossSummary,
  toModelLabPublicCard,
} from "../../apps/web/lib/model-lab/public";
import {
  createModelLabRun,
  isMissingPublicColumnError,
  listModelLabCompares,
  listPublicModelLabRuns,
  recordModelLabCompare,
  resetModelLabStateForTests,
  setModelLabRunPublic,
  updateModelLabRun,
} from "../../apps/web/lib/model-lab/store";
import { toModelLabRunView, type ModelLabCompare, type ModelLabRun } from "../../apps/web/lib/model-lab/types";
import { ModelLabPublicSectionView } from "../../apps/web/components/proof/profile-model-lab-section";

vi.stubGlobal("React", React);

const SECRET_SAMPLE = "Our Q3 brief for the Lantern launch went to the whole studio on Monday morning.";
const HELD_OUT_REAL = "The held-out real text that only the learner should ever see.";

const base = {
  learnerProfileId: "learner-pub",
  voiceModelId: "vm-pub",
  baseModel: "Qwen/Qwen3.5-9B",
  loraRank: 16,
  learningRate: 2e-4,
  maxSteps: 8,
};

async function readyRun(patch: Partial<ModelLabRun> = {}): Promise<ModelLabRun> {
  const created = await createModelLabRun(base);
  return updateModelLabRun(created.id, {
    status: "ready",
    steps: 8,
    exampleCount: 9,
    systemPrompt: "You write product briefs for this purpose: launches.",
    trainingPairs: [{ task: "Write the Lantern brief", text: SECRET_SAMPLE }],
    holdout: { task: "Write the held-out brief", text: HELD_OUT_REAL },
    losses: [2.4567, null, 1.9, 1.2345],
    tokensTrained: 5000,
    checkpointPath: "river://checkpoints/secret-adapter",
    eval: { task: "Write the held-out brief", real: HELD_OUT_REAL, base: "Base answer.", tuned: "Tuned answer." },
    finishedAt: new Date().toISOString(),
    ...patch,
  });
}

function compare(runId: string, id: string, pinnedAt: string | null): ModelLabCompare {
  return { id, runId, prompt: `Prompt ${id}`, baseOutput: `Base ${id}`, tunedOutput: `Tuned ${id}`, createdAt: "2026-12-09T10:00:00.000Z", pinnedAt };
}

beforeEach(() => {
  resetModelLabStateForTests();
});

describe("loss summary", () => {
  test("uses the first and last reported values and never fills gaps", () => {
    expect(modelLabLossSummary([null, 2.5, null, 1.5, null])).toEqual({ first: 2.5, final: 1.5, fell: true });
    expect(modelLabLossSummary([1, 1.2])).toEqual({ first: 1, final: 1.2, fell: false });
    expect(modelLabLossSummary([null, null])).toBeNull();
    expect(modelLabLossSummary([])).toBeNull();
  });

  test("formats to three significant figures", () => {
    expect(formatModelLabLoss(2.4567)).toBe("2.46");
    expect(formatModelLabLoss(0.045678)).toBe("0.0457");
    expect(formatModelLabLoss(12)).toBe("12");
  });
});

describe("public card", () => {
  test("is off by default: a finished run is not shown until the learner opts in", async () => {
    const run = await readyRun();
    expect(run.publicAt).toBeNull();
    expect(run.publicShowEval).toBe(false);
    expect(toModelLabPublicCard({ run, sampleType: "product briefs", pinnedCompares: [] })).toBeNull();
    expect(await listPublicModelLabRuns(base.learnerProfileId)).toEqual([]);
  });

  test("an unfinished run is never shown, even if flagged", async () => {
    const run = await readyRun({ status: "training" });
    expect(toModelLabPublicCard({ run: { ...run, publicAt: "2026-12-09T00:00:00.000Z" }, sampleType: null, pinnedCompares: [] })).toBeNull();
  });

  test("carries stored numbers and nothing private", async () => {
    const run = { ...(await readyRun()), publicAt: "2026-12-09T00:00:00.000Z", publicShowEval: true };
    const card = toModelLabPublicCard({ run, sampleType: "product briefs", pinnedCompares: [] })!;
    expect(card.baseModel).toBe("Qwen/Qwen3.5-9B");
    expect(card.trainingExamples).toBe(9);
    expect(card.steps).toBe(8);
    expect(card.loss).toEqual({ first: 2.4567, final: 1.2345, fell: true });
    expect(card.heldOutSample).toBe(true);
    expect(card.heldOutTest).toEqual({ task: "Write the held-out brief", base: "Base answer.", tuned: "Tuned answer." });
    const json = JSON.stringify(card);
    expect(json).not.toContain("river://");
    expect(json).not.toContain(SECRET_SAMPLE);
    expect(json).not.toContain(HELD_OUT_REAL);
    expect(json).not.toContain("You write product briefs");
  });

  test("the held-out answers need their own opt-in", async () => {
    const run = { ...(await readyRun()), publicAt: "2026-12-09T00:00:00.000Z", publicShowEval: false };
    expect(toModelLabPublicCard({ run, sampleType: null, pinnedCompares: [] })!.heldOutTest).toBeNull();
  });

  test("only pinned compares of this run, at most two", async () => {
    const run = { ...(await readyRun()), publicAt: "2026-12-09T00:00:00.000Z" };
    const card = toModelLabPublicCard({
      run,
      sampleType: null,
      pinnedCompares: [
        compare(run.id, "a", "2026-12-09T01:00:00.000Z"),
        compare(run.id, "b", null),
        compare("other-run", "c", "2026-12-09T01:00:00.000Z"),
        compare(run.id, "d", "2026-12-09T01:00:00.000Z"),
        compare(run.id, "e", "2026-12-09T01:00:00.000Z"),
      ],
    })!;
    expect(card.compares.map((c) => c.id)).toEqual(["a", "d"]);
  });

  test("the rendered section shows the numbers and no private text", async () => {
    const run = { ...(await readyRun()), publicAt: "2026-12-09T00:00:00.000Z", publicShowEval: true };
    const card = toModelLabPublicCard({ run, sampleType: "product briefs", pinnedCompares: [compare(run.id, "a", "2026-12-09T01:00:00.000Z")] })!;
    const html = renderToStaticMarkup(createElement(ModelLabPublicSectionView, { cards: [card], displayName: "Jordan Lee" }));
    expect(html).toContain('data-testid="profile-model-lab"');
    // The card names the kind of model, not the internal id.
    expect(html).toContain("A small open model");
    expect(html).not.toContain("Qwen/Qwen3.5-9B");
    expect(html).toContain("9 of my product briefs");
    expect(html).toContain("2.46 → 1.23");
    expect(html).toContain("Tuned answer.");
    expect(html).toContain("Tuned a");
    expect(html).not.toContain("river://");
    expect(html).not.toContain(SECRET_SAMPLE);
    expect(html).not.toContain(HELD_OUT_REAL);
    expect(renderToStaticMarkup(createElement(ModelLabPublicSectionView, { cards: [], displayName: "Jordan Lee" }))).toBe("");
  });
});

describe("public card store (memory)", () => {
  test("showing, pinning and hiding a run round-trips", async () => {
    const run = await readyRun();
    const first = await recordModelLabCompare({ runId: run.id, learnerProfileId: base.learnerProfileId, prompt: "One", baseOutput: "b1", tunedOutput: "t1" });
    await recordModelLabCompare({ runId: run.id, learnerProfileId: base.learnerProfileId, prompt: "Two", baseOutput: "b2", tunedOutput: "t2" });
    expect(first.pinnedAt).toBeNull();

    const saved = await setModelLabRunPublic({ run, learnerProfileId: base.learnerProfileId, shown: true, showEval: true, pinnedCompareIds: [first.id] });
    expect(saved.run.publicAt).not.toBeNull();
    expect(saved.run.publicShowEval).toBe(true);
    expect(saved.compares.filter((c) => c.pinnedAt).map((c) => c.id)).toEqual([first.id]);
    expect(toModelLabRunView(saved.run).publicAt).toBe(saved.run.publicAt);

    const shown = await listPublicModelLabRuns(base.learnerProfileId);
    expect(shown).toHaveLength(1);
    expect(shown[0]!.pinnedCompares.map((c) => c.id)).toEqual([first.id]);
    expect(await listPublicModelLabRuns("someone-else")).toEqual([]);

    const hidden = await setModelLabRunPublic({ run: saved.run, learnerProfileId: base.learnerProfileId, shown: false, showEval: true, pinnedCompareIds: [] });
    expect(hidden.run.publicAt).toBeNull();
    expect(hidden.run.publicShowEval).toBe(false);
    expect(await listPublicModelLabRuns(base.learnerProfileId)).toEqual([]);
    expect((await listModelLabCompares({ runId: run.id, learnerProfileId: base.learnerProfileId })).every((c) => c.pinnedAt === null)).toBe(true);
  });

  test("another learner cannot change a run", async () => {
    const run = await readyRun();
    await expect(
      setModelLabRunPublic({ run, learnerProfileId: "intruder", shown: true, showEval: false, pinnedCompareIds: [] }),
    ).rejects.toThrow("MODEL_LAB_RUN_NOT_FOUND");
  });

  test("a missing public column is recognised so reads fall back to not shown", () => {
    expect(isMissingPublicColumnError({ code: "42703", message: 'column model_lab_runs.public_at does not exist' })).toBe(true);
    expect(isMissingPublicColumnError({ code: "PGRST204", message: "Could not find the 'pinned_at' column" })).toBe(true);
    expect(isMissingPublicColumnError({ code: "XX", message: "Could not find the 'public_show_eval' column of 'model_lab_runs' in the schema cache" })).toBe(true);
    expect(isMissingPublicColumnError({ code: "23505", message: "duplicate key value" })).toBe(false);
    expect(isMissingPublicColumnError(null)).toBe(false);
  });
});

describe("public card wiring", () => {
  test("the public route checks ownership, readiness and copied passages; the page renders the section", async () => {
    const { readFileSync } = await import("node:fs");
    const route = readFileSync("apps/web/app/api/model-lab/runs/[id]/public/route.ts", "utf8");
    expect(route).toContain("getModelLabRunForOwner");
    expect(route).toContain("MODEL_LAB_RUN_NOT_READY");
    expect(route).toContain("MODEL_LAB_PIN_COPIES_SAMPLE");
    const page = readFileSync("apps/web/app/u/[handle]/page.tsx", "utf8");
    expect(page).toMatch(/modelLabSection=\{[^}]*<ProfileModelLabSection \{\.\.\.sectionProps\} \/>\}/);
    const migration = readFileSync("supabase/migrations/20261209120000_add_model_lab_public_card.sql", "utf8");
    expect(migration).toContain("add column if not exists public_at timestamptz");
    expect(migration).toContain("add column if not exists pinned_at timestamptz");
  });
});
