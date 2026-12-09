import "server-only";

import { BRAND_NAME } from "@/lib/site";
import { appendBuildLog, createJob, insertJobEvent, touchProfileTokenUsage } from "@/lib/runtime";
import { resolveOpenAiModel } from "@/lib/openai-responses";
import type { TutorChatMode } from "@/lib/tutor-chat/events";

/**
 * Bookkeeping for the streaming tutor chat.
 *
 * PRIVACY (Wave 2 P0 fix, 2026-12-09): project build-log rows are rendered on
 * the learner's PUBLIC project page ("Execution history" on
 * /u/[handle]/projects/[slug], which is in the sitemap). Private chat text
 * must therefore never reach the build log. We now:
 * - write NO build-log row for the learner's message (previously
 *   "User message: <full text>");
 * - write a neutral, content-free reply row ("... reply generated for: a
 *   private tutor chat turn", which the dashboard copy filter already treats
 *   as noise) or a failure row with only the error code;
 * - keep the message itself only in the private project.chat job payload
 *   (jobs are never rendered publicly), so the learner's input is still stored;
 * - grow token usage by the same estimate.
 * Failure-isolated: bookkeeping never breaks the chat.
 */

export const TUTOR_CHAT_PUBLIC_LOG_REPLY = "reply generated for: a private tutor chat turn";

async function quietly(label: string, run: () => Promise<unknown>) {
  try {
    await run();
  } catch (error) {
    console.warn(`[tutor-chat] ${label} failed`, error instanceof Error ? error.message : error);
  }
}

/**
 * Called when a message arrives. Intentionally writes nothing to the public
 * build log (see the privacy note above); kept so the route's ordering
 * (request before reply) stays explicit if a private log is added later.
 */
export async function recordTutorChatRequest(_input: {
  mode: TutorChatMode;
  projectId: string;
  userId: string;
  message: string;
  sessionId: string | null;
}): Promise<void> {
  return;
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
  /** Active coaching mode, kept in private job payload / neutral log metadata. */
  coachingMode?: string | null;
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
      payload: { message: input.message.slice(0, 500), streamed: true, coachingMode: input.coachingMode ?? null },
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
            message: `${BRAND_NAME} ${TUTOR_CHAT_PUBLIC_LOG_REPLY}`,
            metadata: { model: resolveOpenAiModel(), streamed: true, coachingMode: input.coachingMode ?? null },
          }
        : {
            projectId: input.projectId,
            userId: input.userId,
            level: "error",
            message: `${BRAND_NAME} response failed: ${input.failureCode ?? "UNKNOWN"}`,
            metadata: { failureCode: input.failureCode ?? null },
          },
    ),
  );

  if (input.ok) await quietly("token usage", () => touchProfileTokenUsage(input.userId, estimateTokens(input.message)));
}

/** Same estimate as runtimeAddProjectChatMessage. */
function estimateTokens(message: string) {
  return Math.max(80, Math.min(1200, Math.round(message.length * 1.8)));
}
