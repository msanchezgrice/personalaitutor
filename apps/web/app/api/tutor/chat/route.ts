import { NextRequest } from "next/server";
import { resolveLearnerRoleLabel } from "@aitutor/shared";
import { z } from "zod";
import { getUserId } from "@/lib/api";
import { requireBillingAccess } from "@/lib/billing-access";
import { resolveModuleGuideForProfile } from "@/lib/artifact-generation";
import { getLatestAssessmentReportForProfile } from "@/lib/anonymous-assessment";
import { aiDeadlineFor, streamOpenAiResponses } from "@/lib/openai-responses";
import { jsonError, runtimeFindProjectById, runtimeFindUserById } from "@/lib/runtime";
import { buildTutorSessionPrompt, getTutorSessionForProject } from "@/lib/tutor-session";
import { loadTutorLearnerContext } from "@/lib/tutor-chat/load-context";
import { buildGenericTutorChatPrompt, buildSessionTutorChatPrompt, TUTOR_CHAT_HISTORY_MAX_TURNS } from "@/lib/tutor-chat/prompt";
import { encodeTutorChatEvent, tutorChatFailureCode, type TutorChatEvent } from "@/lib/tutor-chat/events";
import { recordTutorChatReply, recordTutorChatRequest } from "@/lib/tutor-chat/record";
import { checkTutorChatRateLimit } from "@/lib/tutor-chat/rate-limit";
import { COACHING_MODE_IDS, detectCoachingMode } from "@/lib/tutor/coaching-modes";

/**
 * Streaming tutor chat (2026-12-09). One endpoint for the Chat Tutor tab:
 * - generic project chat, or the checkpointed module session when one is
 *   active for the project (same prompts as /api/projects/[id]/chat and
 *   /tutor-session/message);
 * - adds the learner's own context (career map, course, build log, projects,
 *   Model Lab runs), the lesson the chat was opened from, and the last turns;
 * - Wave 2 career coaching: the learner's linked Career Map (target role,
 *   alternates, quoted résumé lines, translated skills, gaps, proof project,
 *   active track) is injected as grounding, and one of four coaching modes
 *   (mock interview, résumé rewriter, skill-gap drill, proof co-builder) is
 *   detected from the chip opener / in-mode reply header or set explicitly;
 * - streams the reply as NDJSON lines: {type:"meta"}, {type:"delta",text},
 *   then {type:"done"} or {type:"error"}.
 *
 * A failure before the first word is a JSON error with a status code, like
 * the other API routes; a failure mid-stream is an {type:"error"} line. Both
 * tell the learner to retry. Never placeholder text.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const schema = z.object({
  projectId: z.string().min(1).max(80),
  message: z.string().trim().min(1).max(4000),
  moduleId: z
    .string()
    .regex(/^[a-z0-9-]{2,80}$/)
    .nullish(),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(8000) }))
    .max(40)
    .optional(),
  /** Optional explicit coaching mode; otherwise detected from the message and history. */
  coachingMode: z.enum(COACHING_MODE_IDS).nullish(),
});

export async function POST(req: NextRequest) {
  // The stream stops just before the 60 s limit, so the learner gets our own
  // "stopped partway" message. The margin is small: a reply that is still
  // streaming should get nearly all of the time the platform allows.
  const deadlineAt = aiDeadlineFor(60, { marginMs: 4_000 });
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return jsonError("INVALID_BODY", "Invalid chat message", 400, { issues: parsed.error.issues });
  }

  const userId = getUserId(req);
  if (!userId) {
    return jsonError("UNAUTHENTICATED", "Sign in required", 401);
  }
  const access = await requireBillingAccess({ userId });
  if (!access.ok) {
    return access.response;
  }
  const limited = checkTutorChatRateLimit(userId);
  if (!limited.ok) {
    return jsonError("CHAT_RATE_LIMITED", "You're sending messages quickly. Try again in a few minutes.", 429, {
      retryAfterSeconds: limited.retryAfterSeconds,
    });
  }

  const [profile, project] = await Promise.all([
    access.billing?.profile ? Promise.resolve(access.billing.profile) : runtimeFindUserById(userId),
    runtimeFindProjectById(parsed.data.projectId),
  ]);
  if (!profile) {
    return jsonError("USER_NOT_FOUND", "Profile was not found", 404);
  }
  if (!project || project.userId !== profile.id) {
    // Same answer for "missing" and "not yours", so ids can't be probed.
    return jsonError("PROJECT_NOT_FOUND", "Project was not found", 404);
  }

  const message = parsed.data.message;
  const history = (parsed.data.history ?? []).slice(-TUTOR_CHAT_HISTORY_MAX_TURNS * 2);

  const sessionPromise = getTutorSessionForProject({ projectId: project.id, learnerProfileId: profile.id }).catch(() => null);
  const [session, context] = await Promise.all([
    sessionPromise,
    loadTutorLearnerContext({ userId, profile, project, moduleId: parsed.data.moduleId ?? null }),
  ]);
  const activeSession = session && session.status === "active" ? session : null;
  const mode: "tutor_session" | "generic" = activeSession ? "tutor_session" : "generic";
  const coach = context.coach;
  const coachingMode = detectCoachingMode({ explicit: parsed.data.coachingMode ?? null, message, history });

  let prompt: string;
  if (activeSession) {
    const guide = resolveModuleGuideForProfile(profile, activeSession.moduleTitle);
    const report = await getLatestAssessmentReportForProfile(profile.id).catch(() => null);
    const sessionPrompt = buildTutorSessionPrompt({
      session: activeSession,
      guide,
      learner: {
        name: profile.name,
        // Never leak the legacy 'AI Builder' persona into tutor prompts (F7).
        headline: resolveLearnerRoleLabel({ headline: profile.headline, careerPathId: profile.careerPathId }),
        goals: (profile.goals ?? []).map((goal) => String(goal)),
      },
      assessment: report
        ? {
            readinessScore: report.readinessScore,
            headline: report.report.headline,
            topGaps: report.report.gaps.slice(0, 3).map((gap) => gap.title),
          }
        : null,
      message,
    });
    prompt = buildSessionTutorChatPrompt({ sessionPrompt, contextBlock: context.contextBlock, history, coach, coachingMode });
  } else {
    prompt = buildGenericTutorChatPrompt({
      learnerName: profile.name,
      roleLabel: resolveLearnerRoleLabel({ headline: profile.headline, careerPathId: profile.careerPathId }),
      project: { title: project.title, description: project.description },
      contextBlock: context.contextBlock,
      focusBlock: context.focusBlock,
      history,
      message,
      coach,
      coachingMode,
    });
  }

  // Logged while the model starts; awaited before the reply is logged so the build log stays in order.
  const requestLogged = recordTutorChatRequest({ mode, projectId: project.id, userId: profile.id, message, sessionId: activeSession?.id ?? null });

  const upstream = new AbortController();
  req.signal?.addEventListener("abort", () => upstream.abort());
  const iterator = streamOpenAiResponses({
    prompt,
    // Coaching modes (interview questions, rewrites, drills) read better with a little more range.
    temperature: coachingMode ? 0.4 : activeSession ? 0.3 : 0.2,
    tier: "everyday",
    feature: "tutor-chat",
    signal: upstream.signal,
    deadlineAt,
  });

  // Wait for the first words, so a provider failure is still a normal JSON error with a status code.
  let first: IteratorResult<string, void>;
  try {
    first = await iterator.next();
  } catch (error) {
    const reason = error instanceof Error ? error.message : "UNKNOWN";
    const code = tutorChatFailureCode(reason);
    await requestLogged;
    await recordTutorChatReply({ mode, projectId: project.id, userId: profile.id, message, ok: false, failureCode: code, reason, coachingMode });
    return jsonError(code, "Your tutor couldn't answer just now. Send your message again in a moment.", 502, {
      recoveryAction: "Retry in a minute",
    });
  }

  const head = first;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: TutorChatEvent) => {
        try {
          controller.enqueue(encodeTutorChatEvent(event));
        } catch {
          // The browser went away; the loop below stops on the abort.
        }
      };
      let reply = "";
      send({ type: "meta", mode, moduleId: context.focusModule?.id ?? null, coachingMode, grounded: coach.grounded });
      try {
        if (!head.done) {
          reply += head.value;
          send({ type: "delta", text: head.value });
          for (;;) {
            const next = await iterator.next();
            if (next.done) break;
            reply += next.value;
            send({ type: "delta", text: next.value });
          }
        }
        send({ type: "done" });
        await requestLogged;
        await recordTutorChatReply({ mode, projectId: project.id, userId: profile.id, message, ok: true, reply, coachingMode });
      } catch (error) {
        const reason = error instanceof Error ? error.message : "UNKNOWN";
        const code = upstream.signal.aborted ? "CLIENT_ABORTED" : tutorChatFailureCode(reason);
        send({
          type: "error",
          code,
          message: "Your tutor stopped partway through that answer. Send your message again to get a full reply.",
        });
        await requestLogged;
        await recordTutorChatReply({ mode, projectId: project.id, userId: profile.id, message, ok: false, failureCode: code, reason, coachingMode });
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      }
    },
    cancel() {
      upstream.abort();
      void iterator.return(undefined);
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    },
  });
}
