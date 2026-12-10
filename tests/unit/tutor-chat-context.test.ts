import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { FOUNDATION_MODULES, type CareerMap } from "@aitutor/shared";
import { buildCourseView } from "@/lib/course-model";
import {
  LEARNER_CONTEXT_MAX_CHARS,
  buildFocusModuleBlock,
  buildLearnerContextBlock,
  clipText,
  playbookStepTitle,
  resolveTutorFocusModule,
  summarizeBuildLogForTutor,
  summarizeCareerMapForTutor,
  summarizeCourseForTutor,
  summarizeModelLabForTutor,
  summarizeProjectsForTutor,
  type LearnerContextInput,
} from "@/lib/tutor-chat/learner-context";
import { buildGenericTutorChatPrompt, buildSessionTutorChatPrompt, trimTutorChatHistory, TUTOR_CHAT_HISTORY_MAX_TURNS } from "@/lib/tutor-chat/prompt";

/**
 * Tutor chat learner context (2026-12-09). The chat used to send one message
 * with only the learner's name, role and project. It now carries a compact,
 * server-built block of the learner's own records; these tests pin what goes
 * in, what never goes in, and the size cap.
 */

const map: CareerMap = {
  person: { displayName: "Example Person", previousTitle: "Producer", previousField: "Game Studio", yearsExperience: "8 years" },
  primary: { titleId: "ai-product-manager", fit: "strong", summary: "Shipping features with cross-functional teams maps to deciding what an AI feature does." },
  alternates: [
    { titleId: "agent-ops-lead", reason: "Runs a process of many moving parts and fixes it when it breaks." },
    { titleId: "model-evaluator", reason: "Playtest notes are close to writing test cases and grading rules." },
  ],
  translations: [
    { before: "Ran playtests", evidence: "ran weekly playtests", now: "Writing eval test cases", explanation: "Playtests are structured tests with criteria." },
    { before: "Wrote launch plans", evidence: "wrote launch plans", now: "Scoping AI features", explanation: "Launch plans are scoped specs." },
    { before: "Managed vendors", evidence: "managed outsourcing vendors", now: "Briefing AI agents", explanation: "Clear briefs work for vendors and agents." },
  ],
  gaps: [
    { gap: "Has not measured model output quality yet", closeWith: "Build a small eval set" },
    { gap: "No shipped AI feature to point to", closeWith: "Ship one small assistant" },
  ],
  proofPlan: {
    site: { headline: "From producer to AI PM", summary: "A page that shows the route from producing games to AI product work." },
    model: { name: "voice-v1", sampleType: "launch notes", summary: "A model that writes launch notes the way I do." },
    buildLog: { firstPostTitle: "How I turned playtests into evals", summary: "A short post on turning a playtest form into an eval." },
  },
  neighbors: [],
};

function baseInput(overrides: Partial<LearnerContextInput> = {}): LearnerContextInput {
  return {
    learner: { name: "Maya Ortiz", roleLabel: "Producer" },
    map: summarizeCareerMapForTutor(map),
    course: summarizeCourseForTutor(
      buildCourseView("product-management", {
        completedTutorTitles: [FOUNDATION_MODULES[0].title],
        startedModuleIds: [FOUNDATION_MODULES[1].id],
        proof: { site: false, model: false, log: false },
        lab: null,
      }),
    ),
    project: { title: FOUNDATION_MODULES[1].title, state: "building" },
    buildLog: summarizeBuildLogForTutor([
      { title: "Older post", status: "published", publishedAt: "2026-11-01T10:00:00.000Z", updatedAt: "2026-11-01T10:00:00.000Z" },
      { title: "How I turned playtests into evals", status: "draft", publishedAt: null, updatedAt: "2026-12-05T10:00:00.000Z" },
    ]),
    projects: summarizeProjectsForTutor([
      { title: FOUNDATION_MODULES[1].title, state: "building", updatedAt: "2026-12-08T10:00:00.000Z" },
      { title: "Starter AI Build", state: "planned", updatedAt: "2026-12-01T10:00:00.000Z" },
      { title: "Old thing", state: "archived", updatedAt: "2026-12-09T10:00:00.000Z" },
    ]),
    modelLab: summarizeModelLabForTutor([
      { baseModel: "Qwen/Qwen3-4B-Instruct", status: "ready", createdAt: "2026-12-07T10:00:00.000Z", finishedAt: "2026-12-07T10:05:00.000Z" },
    ]),
    ...overrides,
  };
}

describe("summarizeCareerMapForTutor", () => {
  test("keeps the target title, translations, gaps and alternates", () => {
    const summary = summarizeCareerMapForTutor(map)!;
    expect(summary.newTitle).toBe("AI Product Manager");
    expect(summary.previousTitle).toBe("Producer");
    expect(summary.fitLabel).toBe("strong match");
    expect(summary.topSkills).toEqual(["Writing eval test cases", "Scoping AI features", "Briefing AI agents"]);
    expect(summary.gaps).toHaveLength(2);
    // Retired ids show the live family that replaced them (2026-12-10).
    expect(summary.alternates).toEqual(["AI Specialist", "AI Trainer"]);
  });

  test("no map means no map context", () => {
    expect(summarizeCareerMapForTutor(null)).toBeNull();
  });
});

describe("buildLearnerContextBlock", () => {
  test("includes the map, course, project, build log and Model Lab facts", () => {
    const block = buildLearnerContextBlock(baseInput());
    expect(block).toContain("Learner: Maya Ortiz, currently Producer");
    expect(block).toContain("Career map target title: AI Product Manager (from Producer), strong match");
    expect(block).toContain("Writing eval test cases");
    expect(block).toContain("Gaps to close: Has not measured model output quality yet");
    expect(block).toMatch(/Course: .+ track, 1 of \d+ modules done/);
    expect(block).toContain(`Modules started: ${FOUNDATION_MODULES[1].title}`);
    expect(block).toContain(`This chat's project: ${FOUNDATION_MODULES[1].title} (building)`);
    expect(block).toContain("Other recent projects: Starter AI Build (planned)");
    expect(block).not.toContain("Old thing");
    // Newest post first.
    expect(block.indexOf("How I turned playtests into evals")).toBeLessThan(block.indexOf("Older post"));
    expect(block).toContain("Model Lab runs: Qwen/Qwen3-4B-Instruct, ready 2026-12-07");
  });

  test("says what is missing instead of guessing", () => {
    const block = buildLearnerContextBlock(baseInput({ map: null, buildLog: [], modelLab: [] }));
    expect(block).toContain("Career map: none linked yet");
    expect(block).toContain("Build log posts: none yet");
    expect(block).not.toContain("Model Lab runs");
    expect(block).not.toContain("target title");
  });

  test("stays under the size cap even with very long records", () => {
    const long = "x".repeat(5000);
    const block = buildLearnerContextBlock(
      baseInput({
        learner: { name: long, roleLabel: long },
        projects: Array.from({ length: 10 }, (_, index) => ({ title: `${long}${index}`, state: "building" as const })),
        buildLog: Array.from({ length: 3 }, () => ({ title: long, status: "draft" as const, date: null })),
      }),
    );
    expect(block.length).toBeLessThanOrEqual(LEARNER_CONTEXT_MAX_CHARS);
    for (const line of block.split("\n")) expect(line.length).toBeLessThanOrEqual(220);
  });

  test("never carries Model Lab internals", () => {
    const runs = summarizeModelLabForTutor([
      {
        baseModel: "base",
        status: "failed",
        createdAt: "2026-12-01T00:00:00.000Z",
        finishedAt: null,
        // Extra fields a store row has must not reach the block.
        ...({ checkpointPath: "river://secret/checkpoint", errorMessage: "billing state" } as object),
      } as never,
    ]);
    expect(Object.keys(runs[0]).sort()).toEqual(["baseModel", "date", "status"]);
    const block = buildLearnerContextBlock(baseInput({ modelLab: runs }));
    expect(block).not.toContain("river://");
    expect(block).not.toContain("billing state");
  });
});

describe("focus module", () => {
  test("resolves a tutor-run module with short step titles", () => {
    const module = FOUNDATION_MODULES[0];
    const focus = resolveTutorFocusModule(module.id, "started")!;
    expect(focus.kind).toBe("tutor");
    expect(focus.title).toBe(module.title);
    expect(focus.steps.length).toBe(Math.min(6, module.playbook.steps.length));
    for (const step of focus.steps) expect(step.length).toBeLessThanOrEqual(110);
    const block = buildFocusModuleBlock(focus);
    expect(block).toContain(`Lesson: ${module.title} (started)`);
    expect(block).toContain("1. ");
    expect(block).toContain("Proof to capture:");
  });

  test("resolves Model Lab and Proof Studio modules from the course", () => {
    expect(resolveTutorFocusModule("lab-lora-run")?.kind).toBe("lab");
    expect(resolveTutorFocusModule("proof-build-log")?.title).toBe("Write your build log");
  });

  test("unknown or empty ids resolve to nothing", () => {
    expect(resolveTutorFocusModule("not-a-module")).toBeNull();
    expect(resolveTutorFocusModule("")).toBeNull();
    expect(resolveTutorFocusModule(null)).toBeNull();
    expect(buildFocusModuleBlock(null)).toBe("");
  });

  test("playbookStepTitle keeps the first sentence only", () => {
    expect(playbookStepTitle('Map the queue (8 min). Paste this prompt: "List [x]". Paste the output.')).toBe("Map the queue (8 min)");
  });

  test("clipText collapses whitespace and cuts with an ellipsis", () => {
    expect(clipText("  a \n b  ")).toBe("a b");
    expect(clipText("abcdefghij", 6)).toBe("abc...");
  });
});

describe("tutor chat prompts", () => {
  const history = [
    { role: "user" as const, text: "How do I start?" },
    { role: "assistant" as const, text: "Paste your last launch plan." },
  ];

  test("the generic prompt carries context, lesson, history and the greeting rule", () => {
    const prompt = buildGenericTutorChatPrompt({
      learnerName: "Maya Ortiz",
      roleLabel: "Producer",
      project: { title: "Starter AI Build", description: "A starter project." },
      contextBlock: buildLearnerContextBlock(baseInput()),
      focusBlock: buildFocusModuleBlock(resolveTutorFocusModule(FOUNDATION_MODULES[0].id)),
      history,
      message: "hey",
    });
    expect(prompt).toContain("## What you know about this learner");
    expect(prompt).toContain("Never invent progress");
    expect(prompt).toContain("## The lesson they opened this chat from");
    expect(prompt).toContain("Keep the conversation on this lesson");
    expect(prompt).toContain("Learner: How do I start?");
    expect(prompt).toContain("Tutor: Paste your last launch plan.");
    expect(prompt).toContain("only a greeting or short opener");
    expect(prompt).toContain("Otherwise respond in <= 6 sentences");
    expect(prompt.trimEnd().endsWith("Learner message: hey")).toBe(true);
  });

  test("the session prompt is kept whole after the learner context", () => {
    const sessionPrompt = "You are My AI Skill Tutor, running a structured session.\nLearner message: next step?";
    const prompt = buildSessionTutorChatPrompt({ sessionPrompt, contextBlock: "Learner: Maya", history });
    expect(prompt.indexOf("## What you know about this learner")).toBeLessThan(prompt.indexOf(sessionPrompt));
    expect(prompt.endsWith(sessionPrompt)).toBe(true);
  });

  test("history keeps only the latest turns and drops empty ones", () => {
    const many = Array.from({ length: 20 }, (_, index) => ({ role: (index % 2 ? "assistant" : "user") as "user" | "assistant", text: `turn ${index}` }));
    const trimmed = trimTutorChatHistory([...many, { role: "user", text: "   " }]);
    expect(trimmed).toHaveLength(TUTOR_CHAT_HISTORY_MAX_TURNS);
    expect(trimmed[trimmed.length - 1].text).toBe("turn 19");
  });
});

describe("the chat route reads only the learner's own records", () => {
  const loader = readFileSync(path.resolve(process.cwd(), "apps/web/lib/tutor-chat/load-context.ts"), "utf8");
  const route = readFileSync(path.resolve(process.cwd(), "apps/web/app/api/tutor/chat/route.ts"), "utf8");

  test("the loader is server-only and keys every read by the learner's profile", () => {
    expect(loader).toContain('import "server-only"');
    expect(loader).toContain("getLatestCareerMapForProfile(learnerProfileId)");
    expect(loader).toContain("listBuildLogPosts(learnerProfileId)");
    expect(loader).toContain("listModelLabRunsForProfile(learnerProfileId");
    expect(loader).toMatch(/project\.userId === learnerProfileId/);
  });

  test("the route checks sign-in, billing and project ownership before loading context", () => {
    expect(route.indexOf("getUserId(req)")).toBeLessThan(route.indexOf("loadTutorLearnerContext("));
    expect(route.indexOf("requireBillingAccess(")).toBeLessThan(route.indexOf("loadTutorLearnerContext("));
    expect(route).toContain("project.userId !== profile.id");
  });
});
