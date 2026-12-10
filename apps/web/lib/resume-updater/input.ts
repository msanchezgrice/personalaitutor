/**
 * Input rules for the free résumé updater (/tools/resume-updater). Pure, no
 * I/O, safe to import from the client component (the limits drive the form).
 *
 * One résumé line per line. Lines are trimmed, a leading bullet mark is
 * removed, empty lines are dropped, and each line is capped at 300 characters.
 * More than 12 lines is refused with a clear message: lines are never dropped
 * silently. The whole paste may be at most 4,000 characters. The optional job
 * title is cleaned and capped at 80 characters.
 */

export const RESUME_UPDATER_MAX_LINES = 12;
export const RESUME_UPDATER_MAX_LINE_CHARS = 300;
export const RESUME_UPDATER_MAX_INPUT_CHARS = 4000;
export const RESUME_UPDATER_MAX_TITLE_CHARS = 80;

export type ResumeUpdaterLine = {
  /** 1-based position among the kept lines. */
  index: number;
  /** The line as we use it: trimmed, bullet mark removed, capped. */
  text: string;
  /** True when the line was longer than the cap and was cut. */
  truncated: boolean;
};

export type ResumeUpdaterInputResult =
  | { ok: true; lines: ResumeUpdaterLine[]; title: string | null }
  | { ok: false; code: "RESUME_UPDATER_EMPTY" | "RESUME_UPDATER_TOO_MANY_LINES" | "RESUME_UPDATER_TOO_LONG"; message: string };

// Control characters other than tab and newline.
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
// A leading bullet mark ("•", "-", "*", "–", "·", "▪", "‣", "o ") followed by a space.
const BULLET_MARK = /^(?:[•\-*–—·▪‣●◦]|o(?=\s))\s*/u;

function cleanLine(raw: string): string {
  return raw.replace(CONTROL_CHARS, "").replace(/\t/g, " ").trim().replace(BULLET_MARK, "").replace(/\s+/g, " ").trim();
}

function capLine(text: string): { text: string; truncated: boolean } {
  if (text.length <= RESUME_UPDATER_MAX_LINE_CHARS) return { text, truncated: false };
  return { text: text.slice(0, RESUME_UPDATER_MAX_LINE_CHARS).trimEnd(), truncated: true };
}

/** Cleans and caps the optional job title; null when nothing is left. */
export function normalizeResumeUpdaterTitle(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(CONTROL_CHARS, " ").replace(/\s+/g, " ").trim().slice(0, RESUME_UPDATER_MAX_TITLE_CHARS).trim();
  return cleaned || null;
}

export function parseResumeUpdaterInput(input: { text: unknown; title?: unknown }): ResumeUpdaterInputResult {
  const text = typeof input.text === "string" ? input.text : "";
  if (text.length > RESUME_UPDATER_MAX_INPUT_CHARS) {
    return {
      ok: false,
      code: "RESUME_UPDATER_TOO_LONG",
      message: `Keep it under ${RESUME_UPDATER_MAX_INPUT_CHARS.toLocaleString("en-US")} characters: paste up to ${RESUME_UPDATER_MAX_LINES} lines at a time.`,
    };
  }
  const kept = text
    .split(/\r\n|\r|\n/)
    .map(cleanLine)
    .filter(Boolean);
  if (!kept.length) {
    return { ok: false, code: "RESUME_UPDATER_EMPTY", message: "Paste at least one line from your résumé, one line per task." };
  }
  if (kept.length > RESUME_UPDATER_MAX_LINES) {
    return {
      ok: false,
      code: "RESUME_UPDATER_TOO_MANY_LINES",
      message: `Paste up to ${RESUME_UPDATER_MAX_LINES} lines at a time. You pasted ${kept.length}. Remove ${kept.length - RESUME_UPDATER_MAX_LINES} and try again.`,
    };
  }
  const lines = kept.map((line, position) => ({ index: position + 1, ...capLine(line) }));
  return { ok: true, lines, title: normalizeResumeUpdaterTitle(input.title) };
}
