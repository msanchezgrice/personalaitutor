import { describe, expect, test } from "vitest";
import { modelDisplayKind, modelDisplayLabel } from "@/lib/model-display";

describe("modelDisplayLabel", () => {
  test("hosted model ids read as a standard AI model", () => {
    for (const id of ["gpt-4.1-mini", "gpt-4.1", "gpt-6.1-terra", "claude-sonnet-5-5", "gemini-4-neon"]) {
      expect(modelDisplayLabel(id)).toBe("A standard AI model");
    }
  });

  test("open-weight model ids read as a small open model", () => {
    expect(modelDisplayKind("Qwen/Qwen3.5-9B")).toBe("open");
    expect(modelDisplayLabel("Qwen/Qwen3.5-9B")).toBe("A small open model");
    expect(modelDisplayLabel("meta-llama/Llama-3.1-8B")).toBe("A small open model");
  });

  test("a missing id still gets a label, and the sentence form is lowercase", () => {
    expect(modelDisplayLabel(null)).toBe("A standard AI model");
    expect(modelDisplayLabel("", { inSentence: true })).toBe("a standard AI model");
    expect(modelDisplayLabel("Qwen/Qwen3.5-9B", { inSentence: true })).toBe("a small open model");
  });

  test("no label ever contains the id", () => {
    for (const id of ["gpt-4.1-mini", "Qwen/Qwen3.5-9B"]) {
      expect(modelDisplayLabel(id)).not.toContain(id);
    }
  });
});
