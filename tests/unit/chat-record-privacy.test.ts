import { beforeEach, describe, expect, test, vi } from "vitest";

/**
 * Wave 2 P0 (2026-12-09): project build-log rows render on the learner's
 * PUBLIC project page, so private tutor-chat text must never be written to
 * the build log. The message is kept only in the private project.chat job.
 */

const calls = vi.hoisted(() => ({
  buildLog: [] as Array<{ message: string; metadata?: Record<string, unknown> }>,
  jobs: [] as Array<{ payload: Record<string, unknown> }>,
  jobEvents: [] as Array<{ message: string }>,
}));

vi.mock("@/lib/runtime", () => ({
  appendBuildLog: async (entry: { message: string; metadata?: Record<string, unknown> }) => {
    calls.buildLog.push(entry);
  },
  createJob: async (job: { payload: Record<string, unknown> }) => {
    calls.jobs.push(job);
    return "job-1";
  },
  insertJobEvent: async (event: { message: string }) => {
    calls.jobEvents.push(event);
  },
  touchProfileTokenUsage: async () => undefined,
}));
vi.mock("@/lib/openai-responses", () => ({ resolveOpenAiModel: () => "gpt-test" }));

const SECRET = "My manager Pat is terrible and I make $84,000 at Acme Insurance";

beforeEach(() => {
  calls.buildLog = [];
  calls.jobs = [];
  calls.jobEvents = [];
});

describe("tutor chat bookkeeping privacy", () => {
  test("the request writes nothing to the public build log", async () => {
    const { recordTutorChatRequest } = await import("@/lib/tutor-chat/record");
    await recordTutorChatRequest({ mode: "generic", projectId: "p1", userId: "u1", message: SECRET, sessionId: null });
    await recordTutorChatRequest({ mode: "tutor_session", projectId: "p1", userId: "u1", message: SECRET, sessionId: "s1" });
    expect(calls.buildLog).toEqual([]);
  });

  test("a reply logs a neutral, content-free build-log row; the text stays in the private job", async () => {
    const { recordTutorChatReply, TUTOR_CHAT_PUBLIC_LOG_REPLY } = await import("@/lib/tutor-chat/record");
    await recordTutorChatReply({ mode: "generic", projectId: "p1", userId: "u1", message: SECRET, ok: true, reply: "ok", coachingMode: "mock_interview" });
    expect(calls.buildLog).toHaveLength(1);
    expect(calls.buildLog[0].message).toContain(TUTOR_CHAT_PUBLIC_LOG_REPLY);
    expect(JSON.stringify(calls.buildLog)).not.toContain("Pat");
    expect(JSON.stringify(calls.buildLog)).not.toContain("84,000");
    expect(calls.buildLog[0].message).not.toMatch(/^User message:/);
    expect(calls.jobs[0].payload.message).toBe(SECRET);
    expect(calls.jobs[0].payload.coachingMode).toBe("mock_interview");
  });

  test("a failed reply logs only the error code publicly", async () => {
    const { recordTutorChatReply } = await import("@/lib/tutor-chat/record");
    await recordTutorChatReply({ mode: "generic", projectId: "p1", userId: "u1", message: SECRET, ok: false, failureCode: "OPENAI_CHAT_FAILED", reason: `echo: ${SECRET}` });
    expect(calls.buildLog).toHaveLength(1);
    expect(calls.buildLog[0].message).toContain("response failed: OPENAI_CHAT_FAILED");
    expect(JSON.stringify(calls.buildLog)).not.toContain("Pat");
  });

  test("the reply row is filtered from dashboard hero copy as bookkeeping noise", async () => {
    const { TUTOR_CHAT_PUBLIC_LOG_REPLY } = await import("@/lib/tutor-chat/record");
    const { isDashboardCopyNoise } = await import("@/lib/dashboard-copy");
    expect(isDashboardCopyNoise(`AI Tutor ${TUTOR_CHAT_PUBLIC_LOG_REPLY}`)).toBe(true);
  });
});
