import "server-only";

import { BRAND_NAME } from "@/lib/site";
import { appendBuildLog, createJob, insertJobEvent, touchProfileTokenUsage } from "@/lib/runtime";
import { resolveOpenAiModel } from "@/lib/openai-responses";
import type { TutorChatMode } from "@/lib/tutor-chat/events";

/**
 * Bookkeeping for the streaming tutor chat, matching what the non-streaming
 * routes write (runtimeAddProjectChatMessage and tutor-session/message):
 * - the learner's message goes to the project build log as "User message: ..."
 *   (artifact generation and the admin signup audit read these) or
 *   "Tutor session message: ..." in a session;
 * - a project.chat job records how the reply ended;
 * - token usage grows by the same estimate.
 * Failure-isolated: bookkeeping never breaks the chat.
 */

async function quietly(label: string, run: () => Promise<unknown>) {
  try {
    await run();
  } catch (error) {
    console.warn(`[tutor-chat] ${label} failed`, error instanceof Error ? error.message : error);
  }
}

export async function recordTutorChatRequest(input: {
  mode: TutorChatMode;
  projectId: string;
  userId: string;
  message: string;
  sessionId: string | null;
}) {
  await quietly("request log", () =>
    appendBuildLog(
      input.mode === "tutor_session"
        ? {
            projectId: input.projectId,
            userId: input.userId,
            level: "info",
            message: `Tutor session message: ${input.message.slice(0, 80)}`,
            metadata: { tutorSessionId: input.sessionId },
          }
        : {
            projectId: input.projectId,
            userId: input.userId,
            level: "info",
            message: `User message: ${input.message}`,
          },
    ),
  );
}

export async function recordTutorChatReply(input: {
  mode: TutorChatMode;
  projectId: string;
  userId: string;
  message: string;
  ok: boolean;
  reply?: string;
  failureCode?: string;
  reason?: string;
}) {
  if (input.mode === "tutor_session") {
    // The session route keeps no job rows; only usage is counted.
    if (input.ok) await quietly("token usage", () => touchProfileTokenUsage(input.userId, estimateTokens(input.message)));
    return;
  }

  await quietly("job", async () => {
    const jobId = await createJob({
      userId: input.userId,
      projectId: input.projectId,
      type: "project.chat",
      payload: { message: input.message.slice(0, 500), streamed: true },
      status: input.ok ? "completed" : "failed",
    });
    await insertJobEvent({
      jobId,
      userId: input.userId,
      projectId: input.projectId,
      type: input.ok ? "job.completed" : "job.failed",
      message: input.ok ? "project.chat completed" : `project.chat failed (${input.failureCode ?? "UNKNOWN"})`,
      payload: input.ok ? {} : { failureCode: input.failureCode ?? null, reason: (input.reason ?? "").slice(0, 300) },
    });
  });

  await quietly("reply log", () =>
    appendBuildLog(
      input.ok
        ? {
            projectId: input.projectId,
            userId: input.userId,
            level: "success",
            message: `${BRAND_NAME} reply generated for: ${input.message.slice(0, 80)}`,
            metadata: { model: resolveOpenAiModel(), streamed: true },
          }
        : {
            projectId: input.projectId,
            userId: input.userId,
            level: "error",
            message: `${BRAND_NAME} response failed: ${input.failureCode ?? "UNKNOWN"}`,
            metadata: { reason: (input.reason ?? "").slice(0, 300) },
          },
    ),
  );

  if (input.ok) await quietly("token usage", () => touchProfileTokenUsage(input.userId, estimateTokens(input.message)));
}

/** Same estimate as runtimeAddProjectChatMessage. */
function estimateTokens(message: string) {
  return Math.max(80, Math.min(1200, Math.round(message.length * 1.8)));
}
