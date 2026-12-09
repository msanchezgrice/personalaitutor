import { describe, expect, test } from "vitest";
import { buildModelLabResumeKit, modelLabResumeKitText, type ModelLabResumeFacts } from "../../apps/web/lib/model-lab/resume-kit";

const facts: ModelLabResumeFacts = {
  baseModel: "Qwen/Qwen3.5-9B",
  loraRank: 16,
  sampleType: "product briefs",
  trainingExamples: 23,
  heldOutSample: true,
  steps: 8,
  losses: [2.4567, null, 1.9, 1.2345],
  hasEval: true,
  compareCount: 2,
};

/** Every number in the text, so a test can check none was made up. */
function numbersIn(text: string): string[] {
  return text.match(/\d+(?:\.\d+)?/g) ?? [];
}

describe("model lab résumé kit", () => {
  test("the résumé line uses the run's own numbers", () => {
    const kit = buildModelLabResumeKit(facts);
    expect(kit.resumeLine).toBe(
      "Fine-tuned a rank-16 LoRA adapter on Qwen/Qwen3.5-9B with 23 of my own product briefs; training loss fell from 2.46 to 1.23 over 8 steps. Tested it against the base model on a held-out sample it never saw.",
    );
    expect(kit.talkingPoints).toHaveLength(3);
  });

  test("no number appears that is not in the run's facts", () => {
    const kit = buildModelLabResumeKit(facts);
    const allowed = new Set(["16", "3.5", "9", "23", "2.46", "1.23", "8", "2", "1"]);
    for (const value of numbersIn([kit.resumeLine, ...kit.talkingPoints].join(" "))) {
      expect(allowed.has(value), `unexpected number ${value}`).toBe(true);
    }
  });

  test("is deterministic", () => {
    expect(buildModelLabResumeKit(facts)).toEqual(buildModelLabResumeKit({ ...facts }));
  });

  test("a loss that did not fall is reported as it was", () => {
    const kit = buildModelLabResumeKit({ ...facts, losses: [1.1, 1.4] });
    expect(kit.resumeLine).toContain("training loss went from 1.1 to 1.4 over 8 steps");
    expect(kit.talkingPoints[1]).toContain("did not fall");
    expect(kit.talkingPoints[1]).not.toContain("fit my examples more closely");
  });

  test("missing facts are left out, not guessed", () => {
    const kit = buildModelLabResumeKit({
      ...facts,
      sampleType: "  ",
      losses: [null, null],
      hasEval: false,
      heldOutSample: false,
      compareCount: 0,
    });
    expect(kit.resumeLine).toBe("Fine-tuned a rank-16 LoRA adapter on Qwen/Qwen3.5-9B with 23 of my own writing samples over 8 training steps.");
    expect(kit.resumeLine).not.toContain("loss");
    expect(kit.resumeLine).not.toContain("held-out");
    expect(kit.talkingPoints[0]).not.toContain("held one more piece back");
    expect(kit.talkingPoints[2]).toContain("The way I would judge it");
  });

  test("compares without a held-out test are described as compares", () => {
    const kit = buildModelLabResumeKit({ ...facts, hasEval: false, compareCount: 1 });
    expect(kit.talkingPoints[2]).toContain("side by side on 1 new request,");
    expect(kit.resumeLine).not.toContain("held-out");
  });

  test("the copied text holds the line and every talking point", () => {
    const kit = buildModelLabResumeKit(facts);
    const text = modelLabResumeKitText(kit);
    expect(text.startsWith(kit.resumeLine)).toBe(true);
    for (const point of kit.talkingPoints) expect(text).toContain(`- ${point}`);
  });
});
