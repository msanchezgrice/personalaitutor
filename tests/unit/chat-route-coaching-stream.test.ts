import { beforeEach, describe, expect, test, vi } from "vitest";
import type { CareerMap } from "@aitutor/shared";
import { parseTutorChatEvents, type TutorChatEvent } from "@/lib/tutor-chat/events";
import { emptyCoachContext, summarizeCareerMapForCoach, type TutorCoachContext } from "@/lib/tutor/coach-context";

/**
 * POST /api/tutor/chat end to end with its stores mocked (Wave 2): the
 * learner's Career Map grounding and the coaching mode reach the real prompt,
 * the NDJSON stream carries meta → deltas → done, and failures before or
 * during the stream recover cleanly (JSON 502 / error line, both logged).
 */

const state = vi.hoisted(() => ({
  prompts: [] as string[],
  temperatures: [] as Array<number | undefined>,
  chunks: ["Mock Interview · Question 1 of 5\n", "Walk me through ", "your background."] as string[],
  failBeforeFirst: false,
  failAfter: -1,
  coach: null as unknown,
  replies: [] as Array<{ ok: boolean; failureCode?: string; reply?: string }>,
}));

vi.mock("@/lib/api", () => ({ getUserId: () => "user-1" }));
vi.mock("@/lib/billing-access", () => ({ requireBillingAccess: async () => ({ ok: true }) }));
vi.mock("@/lib/tutor-chat/rate-limit", () => ({ checkTutorChatRateLimit: () => ({ ok: true }) }));
vi.mock("@/lib/artifact-generation", () => ({ resolveModuleGuideForProfile: () => null }));
vi.mock("@/lib/anonymous-assessment", () => ({ getLatestAssessmentReportForProfile: async () => null }));
vi.mock("@/lib/tutor-session", () => ({
  getTutorSessionForProject: async () => null,
  buildTutorSessionPrompt: () => "SESSION",
}));
vi.mock("@/lib/runtime", () => ({
  jsonError: (code: string, message: string, status: number, extra: Record<string, unknown> = {}) =>
    new Response(JSON.stringify({ error: { code, message, ...extra } }), { status, headers: { "content-type": "application/json" } }),
  runtimeFindUserById: async () => ({ id: "user-1", name: "Dana", headline: "Claims Supervisor", careerPathId: null, goals: [] }),
  runtimeFindProjectById: async (id: string) => ({ id, userId: "user-1", title: "Starter AI Build", description: "First build", slug: "starter", state: "building" }),
}));
vi.mock("@/lib/tutor-chat/load-context", () => ({
  loadTutorLearnerContext: async () => ({
    contextBlock: "Learner: Dana, currently Claims Supervisor",
    focusModule: null,
    focusBlock: "",
    targetTitle: null,
    nextModuleTitle: null,
    coach: state.coach,
  }),
}));
vi.mock("@/lib/tutor-chat/record", () => ({
  recordTutorChatRequest: async () => undefined,
  recordTutorChatReply: async (input: { ok: boolean; failureCode?: string; reply?: string }) => {
    state.replies.push({ ok: input.ok, failureCode: input.failureCode, reply: input.reply });
  },
}));
vi.mock("@/lib/openai-responses", () => ({
  aiDeadlineFor: (seconds: number) => Date.now() + seconds * 1000 - 9000,
  streamOpenAiResponses: (input: { prompt: string; temperature?: number }) => {
    state.prompts.push(input.prompt);
    state.temperatures.push(input.temperature);
    return (async function* () {
      if (state.failBeforeFirst) throw new Error("OPENAI_RESPONSE_FAILED:500:boom");
      for (let index = 0; index < state.chunks.length; index += 1) {
        if (index === state.failAfter) throw new Error("OPENAI_RESPONSE_FAILED:stream:overloaded");
        yield state.chunks[index];
      }
    })();
  },
}));

const map: CareerMap = {
  person: { displayName: null, previousTitle: "Claims Supervisor", previousField: "Insurance", yearsExperience: null },
  primary: { titleId: "ai-product-manager", fit: "good", summary: "Running a claims team maps to deciding what an AI feature does.", whatCounted: ["rewrote the intake checklist used by every adjuster"] },
  alternates: [
    { titleId: "agent-ops-lead", reason: "Runs a queue of many moving parts." },
    { titleId: "model-evaluator", reason: "Audit sampling is close to grading rules." },
    { titleId: "ai-solutions-architect", reason: "Explains complex systems to customers." },
  ],
  translations: [{ before: "Audited files", evidence: "audited files for accuracy", now: "Writing eval test cases", explanation: "Audits are tests." }],
  gaps: [
    { gap: "Has not measured model output quality yet", closeWith: "Build a small eval set" },
    { gap: "No shipped AI feature", closeWith: "Ship one small assistant" },
  ],
  proofPlan: {
    site: { headline: "Claims Intake Triage Assistant", summary: "Sorts new claims by missing documents." },
    model: { name: "intake-v1", sampleType: "claim notes", summary: "Drafts intake notes." },
    buildLog: { firstPostTitle: "How I turned audits into evals", summary: "Audit checklist to eval." },
  },
  neighbors: [],
};

async function post(body: Record<string, unknown>) {
  const { POST } = await import("@/app/api/tutor/chat/route");
  const req = new Request("http://localhost/api/tutor/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return POST(req as never);
}

async function readEvents(res: Response): Promise<TutorChatEvent[]> {
  const text = await res.text();
  return parseTutorChatEvents(`${text}\n`).events;
}

beforeEach(() => {
  state.prompts = [];
  state.temperatures = [];
  state.replies = [];
  state.failBeforeFirst = false;
  state.failAfter = -1;
  state.chunks = ["Mock Interview · Question 1 of 5\n", "Walk me through ", "your background."];
  state.coach = summarizeCareerMapForCoach(map, { activeTrack: "Product Management" }) as TutorCoachContext;
});

describe("POST /api/tutor/chat with career coaching", () => {
  test("a mode chip streams a grounded mock interview: meta → deltas → done", async () => {
    const res = await post({ projectId: "p1", message: "Mock interview: Run a realistic 5-question hiring-manager interview." });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/x-ndjson");
    const events = await readEvents(res);
    expect(events[0]).toEqual({ type: "meta", mode: "generic", moduleId: null, coachingMode: "mock_interview", grounded: true });
    expect(events.filter((event) => event.type === "delta").map((event) => (event as { text: string }).text).join("")).toBe(
      "Mock Interview · Question 1 of 5\nWalk me through your background.",
    );
    expect(events[events.length - 1]).toEqual({ type: "done" });

    const prompt = state.prompts[0];
    expect(prompt).toContain("Primary target AI role: AI Product Manager (good match)");
    expect(prompt).toContain('R1. "rewrote the intake checklist used by every adjuster"');
    expect(prompt).toContain("Proof project: Claims Intake Triage Assistant");
    expect(prompt).toContain("Active learning track: Product Management");
    expect(prompt).toContain("## Coaching mode: Mock Interview");
    expect(state.temperatures[0]).toBe(0.4);
    expect(state.replies).toEqual([{ ok: true, failureCode: undefined, reply: "Mock Interview · Question 1 of 5\nWalk me through your background." }]);
  });

  test("the mode stays on from the reply header when the learner answers", async () => {
    state.chunks = ["Mock Interview · Question 2 of 5\n", "Next question."];
    const res = await post({
      projectId: "p1",
      message: "I ran the claims queue and rewrote the checklist.",
      history: [
        { role: "user", text: "Mock interview: go" },
        { role: "assistant", text: "Mock Interview · Question 1 of 5\nWalk me through your background." },
      ],
    });
    const events = await readEvents(res);
    expect((events[0] as { coachingMode?: string }).coachingMode).toBe("mock_interview");
    expect(state.prompts[0]).toContain("Tutor: Mock Interview · Question 1 of 5");
  });

  test("an explicit coachingMode is accepted; an unknown one is rejected", async () => {
    const ok = await post({ projectId: "p1", message: "Let's go", coachingMode: "resume_rewriter" });
    expect((await readEvents(ok))[0]).toMatchObject({ coachingMode: "resume_rewriter" });
    expect(state.prompts[0]).toContain("NEVER invent numbers");

    const bad = await post({ projectId: "p1", message: "Let's go", coachingMode: "write_my_cover_letter" });
    expect(bad.status).toBe(400);
  });

  test("no Career Map: ungrounded, ask-don't-guess fallback, still streams", async () => {
    state.coach = emptyCoachContext();
    state.chunks = ["Happy to help. What role are you aiming for?"];
    const res = await post({ projectId: "p1", message: "How do I start?" });
    const events = await readEvents(res);
    expect(events[0]).toMatchObject({ coachingMode: null, grounded: false });
    expect(events[events.length - 1]).toEqual({ type: "done" });
    expect(state.prompts[0]).toContain("has not linked a Career Map yet");
    expect(state.prompts[0]).not.toContain("Primary target AI role");
    expect(state.temperatures[0]).toBe(0.2);
  });

  test("a provider failure before the first word is a JSON 502 with a retry hint, and is logged", async () => {
    state.failBeforeFirst = true;
    const res = await post({ projectId: "p1", message: "Skill-gap drill: go" });
    expect(res.status).toBe(502);
    const body = (await res.json()) as { error: { code: string; recoveryAction: string } };
    expect(body.error.code).toBe("OPENAI_CHAT_FAILED");
    expect(body.error.recoveryAction).toBe("Retry in a minute");
    expect(state.replies).toEqual([{ ok: false, failureCode: "OPENAI_CHAT_FAILED", reply: undefined }]);
  });

  test("a failure mid-stream keeps the partial words and ends with an error line, never a hang", async () => {
    state.failAfter = 2;
    const res = await post({ projectId: "p1", message: "Mock interview: go" });
    expect(res.status).toBe(200);
    const events = await readEvents(res);
    const types = events.map((event) => event.type);
    expect(types).toEqual(["meta", "delta", "delta", "error"]);
    expect(events[3]).toMatchObject({ type: "error", code: "OPENAI_CHAT_FAILED" });
    expect(state.replies[0]).toMatchObject({ ok: false, failureCode: "OPENAI_CHAT_FAILED" });
  });
});
