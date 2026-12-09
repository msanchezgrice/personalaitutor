import { describe, expect, test } from "vitest";
import { FOUNDATION_MODULES } from "@aitutor/shared";
import { resolveTutorFocusModule } from "@/lib/tutor-chat/learner-context";
import { buildTutorStarterPrompts, TUTOR_STARTER_PROMPT_MAX } from "@/lib/tutor-chat/starter-prompts";

/**
 * Starter prompts (2026-12-09): the chat's "Try asking" chips used to be
 * fixed <span>s that did nothing. They are now buttons built from the lesson
 * the chat was opened from and the learner's target title, with no model call.
 */

describe("buildTutorStarterPrompts", () => {
  const lesson = resolveTutorFocusModule(FOUNDATION_MODULES[0].id)!;

  test("a lesson gives lesson-specific prompts that name the target title", () => {
    const prompts = buildTutorStarterPrompts({ module: lesson, targetTitle: "AI Product Manager" });
    expect(prompts.length).toBeGreaterThan(1);
    expect(prompts.length).toBeLessThanOrEqual(TUTOR_STARTER_PROMPT_MAX);
    expect(prompts.map((entry) => entry.id)).toEqual(["explain-lesson", "walk-first-step", "proof-for-role", "interview-practice"]);
    expect(prompts[0].prompt).toContain(`"${lesson.title}"`);
    expect(prompts[0].prompt).toContain("as an AI Product Manager");
    expect(prompts[1].prompt).toContain(lesson.steps[0].slice(0, 20));
    expect(prompts[3].prompt).toContain("for AI Product Manager");
  });

  test("is deterministic", () => {
    const input = { module: lesson, targetTitle: "Model Evaluator" };
    expect(buildTutorStarterPrompts(input)).toEqual(buildTutorStarterPrompts(input));
    expect(buildTutorStarterPrompts(input)[0].prompt).toContain("as a Model Evaluator");
  });

  test("without a map it still reads naturally", () => {
    const prompts = buildTutorStarterPrompts({ module: lesson, targetTitle: null });
    for (const entry of prompts) {
      expect(entry.prompt).not.toContain("null");
      expect(entry.prompt).not.toContain("undefined");
    }
    expect(prompts[0].prompt).toContain("in the role I'm moving into");
  });

  test("a Model Lab lesson asks how to do it in the lab", () => {
    const prompts = buildTutorStarterPrompts({ module: resolveTutorFocusModule("lab-loss-overfitting"), targetTitle: "AI Engineer" });
    expect(prompts.map((entry) => entry.id)).toContain("do-it-in-lab");
  });

  test("with no lesson it uses the next module and the project", () => {
    const prompts = buildTutorStarterPrompts({
      module: null,
      targetTitle: "AI Operations Lead",
      projectTitle: "Starter AI Build",
      nextModuleTitle: "Checking AI Output",
    });
    expect(prompts.map((entry) => entry.id)).toEqual(["plan-this-week", "experience-to-proof", "project-next-step", "explain-term"]);
    expect(prompts[0].prompt).toContain('My next module is "Checking AI Output"');
    expect(prompts[2].prompt).toContain('"Starter AI Build"');
  });

  test("labels stay short and prompts stay sendable", () => {
    const all = [
      ...buildTutorStarterPrompts({ module: lesson, targetTitle: "Revenue Operations Automation Lead" }),
      ...buildTutorStarterPrompts({ module: null, targetTitle: null, projectTitle: "x".repeat(500) }),
    ];
    for (const entry of all) {
      expect(entry.label.length).toBeLessThanOrEqual(32);
      expect(entry.prompt.length).toBeLessThanOrEqual(400);
    }
  });
});
