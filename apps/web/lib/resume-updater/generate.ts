import "server-only";

import type { CareerRoleFamily } from "@aitutor/shared";
import { callOpenAiResponses, resolveOpenAiWritingModel } from "@/lib/openai-responses";
import { evaluateResumeUpdaterOutput, type ResumeUpdaterRow } from "./evaluate";
import type { ResumeUpdaterLine } from "./input";
import { RESUME_UPDATER_MAX_OUTPUT_TOKENS, buildResumeUpdaterPrompt } from "./prompt";

/**
 * One model call for the résumé lookup, same provider, client and model as
 * the Career Map (`callOpenAiResponses`, `resolveOpenAiWritingModel`, JSON output).
 * An answer that cannot be used is retried once with the problems named; a
 * second failure throws `RESUME_UPDATER_INVALID_OUTPUT`. A missing key throws
 * `OPENAI_CONFIG_MISSING`; upstream errors (`OPENAI_RESPONSE_FAILED:*`,
 * `OPENAI_EMPTY_RESPONSE`) are passed on. There is no fallback content.
 *
 * Nothing here logs the person's lines or the model's answer.
 */

export const RESUME_UPDATER_INVALID_OUTPUT = "RESUME_UPDATER_INVALID_OUTPUT";

async function callModel(prompt: string, model: string, temperature: number, deadlineAt: number): Promise<string> {
  try {
    return await callOpenAiResponses({
      prompt,
      model,
      tier: "writing",
      feature: "resume-updater",
      temperature,
      textFormat: { type: "json_object" },
      maxOutputTokens: RESUME_UPDATER_MAX_OUTPUT_TOKENS,
      // The route's limit is 60 s: 25 s per attempt, 50 s for everything (both prompts and retries).
      timeoutMs: 25_000,
      deadlineAt,
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("OPENAI_API_KEY_MISSING")) throw new Error("OPENAI_CONFIG_MISSING");
    throw error;
  }
}

export async function generateResumeUpdate(input: {
  lines: readonly ResumeUpdaterLine[];
  families: readonly CareerRoleFamily[];
  /** When every model call must have ended (epoch ms). The route passes its own start-based limit. */
  deadlineAt?: number;
}): Promise<{ rows: ResumeUpdaterRow[]; model: string; dropped: number }> {
  const model = resolveOpenAiWritingModel();
  const deadlineAt = Math.min(input.deadlineAt ?? Number.POSITIVE_INFINITY, Date.now() + 50_000);
  const first = evaluateResumeUpdaterOutput(await callModel(buildResumeUpdaterPrompt(input), model, 0.2, deadlineAt), input);
  if (first.ok) return { rows: first.rows, model, dropped: first.dropped };

  const second = evaluateResumeUpdaterOutput(await callModel(buildResumeUpdaterPrompt({ ...input, problems: first.problems }), model, 0.1, deadlineAt), input);
  if (second.ok) return { rows: second.rows, model, dropped: second.dropped };

  // Problems are fixed strings (no quotes from the lines), so they are safe to log.
  console.warn("[resume-updater] answer rejected twice", JSON.stringify({ model, problems: second.problems }));
  throw new Error(RESUME_UPDATER_INVALID_OUTPUT);
}
