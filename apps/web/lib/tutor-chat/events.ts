/**
 * The wire format of the streaming tutor chat (POST /api/tutor/chat): one JSON
 * object per line (NDJSON). gemini-runtime.js reads the same shapes. Pure.
 */

export type TutorChatMode = "tutor_session" | "generic";

export type TutorChatEvent =
  | {
      type: "meta";
      mode: TutorChatMode;
      moduleId: string | null;
      /** Active coaching mode (Wave 2), when one is running. */
      coachingMode?: string | null;
      /** True when the reply is grounded in a linked Career Map. */
      grounded?: boolean;
    }
  | { type: "delta"; text: string }
  | { type: "done" }
  | { type: "error"; code: string; message: string };

const encoder = new TextEncoder();

export function encodeTutorChatEvent(event: TutorChatEvent): Uint8Array {
  return encoder.encode(`${JSON.stringify(event)}\n`);
}

/** Splits buffered NDJSON into complete events and the unfinished last line. Bad lines are skipped. */
export function parseTutorChatEvents(buffer: string): { events: TutorChatEvent[]; rest: string } {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  const events: TutorChatEvent[] = [];
  for (const line of lines) {
    const text = line.trim();
    if (!text) continue;
    try {
      const parsed = JSON.parse(text) as TutorChatEvent;
      if (parsed && typeof parsed.type === "string") events.push(parsed);
    } catch {
      // Skip a malformed line rather than failing the whole reply.
    }
  }
  return { events, rest };
}

/** Maps a provider error (see packages/shared/src/openai-responses.ts) to the code the chat reports. */
export function tutorChatFailureCode(reason: string): string {
  if (reason.startsWith("OPENAI_API_KEY_MISSING") || reason.startsWith("OPENAI_CONFIG_MISSING")) return "OPENAI_CONFIG_MISSING";
  if (reason.startsWith("OPENAI_EMPTY_RESPONSE")) return "OPENAI_EMPTY_RESPONSE";
  return "OPENAI_CHAT_FAILED";
}
