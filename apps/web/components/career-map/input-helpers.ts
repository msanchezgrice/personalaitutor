import {
  CAREER_MAP_INPUT_MAX_CHARS,
  CAREER_MAP_INPUT_MIN_CHARS,
  CAREER_MAP_ROLE_COUNT,
  CAREER_MAP_STARTER_CHIPS,
  type CareerMapSource,
  type CareerMapStarterChip,
} from "@aitutor/shared";

/**
 * Pure helpers for the /map input flow and the map result page: input
 * validation, the hero draft hand-off, honest progress copy and the mapping
 * from API error codes to sentences a person can act on. No React, no browser
 * globals, so they are unit-tested directly.
 */

/** Same cap the extract route enforces. */
export const CAREER_MAP_UPLOAD_MAX_BYTES = 4 * 1024 * 1024;
export const CAREER_MAP_UPLOAD_ACCEPT = ".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain";

const numberFormat = new Intl.NumberFormat("en-US");

export function formatCount(value: number): string {
  return numberFormat.format(value);
}

export type InputCheck =
  | { ok: true; chars: number }
  | { ok: false; chars: number; reason: "empty" | "short" | "long"; message: string };

/** Counts trimmed characters, the same way the API does. */
export function checkCareerMapInput(text: string): InputCheck {
  const chars = text.trim().length;
  if (chars === 0) {
    return { ok: false, chars, reason: "empty", message: "Paste your résumé or describe your last job to start." };
  }
  if (chars < CAREER_MAP_INPUT_MIN_CHARS) {
    const missing = CAREER_MAP_INPUT_MIN_CHARS - chars;
    return {
      ok: false,
      chars,
      reason: "short",
      message: `Add at least ${missing} more character${missing === 1 ? "" : "s"}. A title, what you did and one result is enough.`,
    };
  }
  if (chars > CAREER_MAP_INPUT_MAX_CHARS) {
    const extra = chars - CAREER_MAP_INPUT_MAX_CHARS;
    return {
      ok: false,
      chars,
      reason: "long",
      message: `That is ${formatCount(extra)} characters over the limit. Cut older roles or long skill lists first.`,
    };
  }
  return { ok: true, chars };
}

/**
 * Below this many characters a valid input still maps, but the map has little
 * to quote. The input page nudges for one more concrete detail.
 */
export const CAREER_MAP_SHORT_INPUT_HINT_CHARS = 150;

export const CAREER_MAP_SHORT_INPUT_HINT =
  "That works. One more line with a tool you used or a result you got makes the map sharper.";

/** The nudge for a valid but short input, or null when none is needed. */
export function shortCareerMapInputHint(check: InputCheck): string | null {
  return check.ok && check.chars < CAREER_MAP_SHORT_INPUT_HINT_CHARS ? CAREER_MAP_SHORT_INPUT_HINT : null;
}

/** "1,204 / 20,000 characters" */
export function formatCharacterCount(chars: number): string {
  return `${formatCount(chars)} / ${formatCount(CAREER_MAP_INPUT_MAX_CHARS)} characters`;
}

export type CareerMapDraft = { text: string; source: Extract<CareerMapSource, "paste" | "describe"> };

/** Parses the hero hand-off stored in sessionStorage. Returns null for anything malformed. */
export function parseCareerMapDraft(raw: string | null | undefined): CareerMapDraft | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== "object") return null;
    const text = (value as { text?: unknown }).text;
    const source = (value as { source?: unknown }).source;
    if (typeof text !== "string" || !text.trim()) return null;
    return { text: text.slice(0, CAREER_MAP_INPUT_MAX_CHARS + 2000), source: source === "describe" ? "describe" : "paste" };
  } catch {
    return null;
  }
}

/** Should the input page start generating as soon as it mounts? */
export function shouldAutoStart(draft: CareerMapDraft | null, from: string | null | undefined): boolean {
  return from === "home" && draft !== null && checkCareerMapInput(draft.text).ok;
}

export type UploadCheck = { ok: true } | { ok: false; code: "RESUME_FILE_TOO_LARGE" | "RESUME_FILE_UNSUPPORTED" };

/** Client-side pre-check so an obviously wrong file never leaves the browser. The server checks again. */
export function checkUploadFile(file: { name: string; size: number }): UploadCheck {
  const name = file.name.toLowerCase();
  if (!/\.(pdf|docx|txt)$/.test(name)) return { ok: false, code: "RESUME_FILE_UNSUPPORTED" };
  if (file.size > CAREER_MAP_UPLOAD_MAX_BYTES) return { ok: false, code: "RESUME_FILE_TOO_LARGE" };
  return { ok: true };
}

/**
 * Progress copy for the ~23-second wait. The map is drawn in one model call,
 * so these show what is happening during that window alongside the real elapsed
 * clock, without fake percentages.
 */
export type ProgressStepState = "done" | "active" | "pending";
export type CareerMapProgressStep = { afterSeconds: number; label: string };

export const CAREER_MAP_PROGRESS_STEPS: ReadonlyArray<CareerMapProgressStep> = [
  { afterSeconds: 0, label: "Reading what you did, line by line…" },
  { afterSeconds: 4, label: "Mapping AI-era titles…" },
  { afterSeconds: 10, label: "Drafting your proof plan…" },
];

export function careerMapProgressStepStates(
  elapsedSeconds: number,
  redirecting = false,
): Array<{ label: string; state: ProgressStepState }> {
  return CAREER_MAP_PROGRESS_STEPS.map((step, index) => {
    if (redirecting) {
      return { label: step.label, state: "done" };
    }
    const next = CAREER_MAP_PROGRESS_STEPS[index + 1];
    if (next && elapsedSeconds >= next.afterSeconds) {
      return { label: step.label, state: "done" };
    }
    if (elapsedSeconds >= step.afterSeconds) {
      return { label: step.label, state: "active" };
    }
    return { label: step.label, state: "pending" };
  });
}

export const CAREER_MAP_PROGRESS_STAGES: ReadonlyArray<{ afterSeconds: number; message: string }> = [
  { afterSeconds: 0, message: "Reading what you did, line by line…" },
  { afterSeconds: 4, message: `Mapping ${CAREER_MAP_ROLE_COUNT} posted job titles…` },
  { afterSeconds: 10, message: "Drafting your proof plan…" },
  { afterSeconds: 18, message: "Checking every translation against your own words…" },
  { afterSeconds: 30, message: "Still working. A translation that did not match your text gets redone, which adds time." },
  { afterSeconds: 60, message: "This is taking longer than usual. You can keep waiting; we stop after two minutes." },
];

export function careerMapProgressMessage(elapsedSeconds: number): string {
  let message = CAREER_MAP_PROGRESS_STAGES[0].message;
  for (const stage of CAREER_MAP_PROGRESS_STAGES) {
    if (elapsedSeconds >= stage.afterSeconds) message = stage.message;
  }
  return message;
}

/** Smooth elapsed-time progress percentage (12% -> 95%, then 100% on redirect). */
export function careerMapProgressPercent(elapsedSeconds: number, redirecting = false): number {
  if (redirecting) return 100;
  const safe = Math.max(0, elapsedSeconds);
  if (safe <= 22) {
    return Math.min(88, 12 + Math.round((safe / 22) * 76));
  }
  return Math.min(95, 88 + Math.floor((safe - 22) / 5));
}

/** "in about 40 minutes" / "in about 2 hours" / "in a minute" */
export function formatRetryAfter(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe <= 90) return "in a minute";
  const minutes = Math.round(safe / 60);
  if (minutes < 60) return `in about ${minutes} minutes`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `in about ${hours} hour${hours === 1 ? "" : "s"}`;
  return "tomorrow";
}

export type CareerMapErrorAction = "retry" | "edit" | "upload" | "paste" | "wait" | "start-over";

export type CareerMapErrorCopy = {
  code: string;
  title: string;
  message: string;
  action: CareerMapErrorAction;
  actionLabel: string;
  retryAfterSeconds?: number;
};

export type ApiErrorInput = {
  code?: string | null;
  status?: number | null;
  reason?: string | null;
  retryAfterSeconds?: number | null;
};

/** Every error code the career-map routes return, plus the two transport failures. */
export const CAREER_MAP_ERROR_CODES = [
  "INVALID_BODY",
  "CAREER_MAP_INPUT_TOO_SHORT",
  "CAREER_MAP_RATE_LIMITED",
  "OPENAI_CONFIG_MISSING",
  "CAREER_MAP_FAILED",
  "CAREER_MAP_NOT_WORK",
  "RESUME_FILE_TOO_LARGE",
  "RESUME_FILE_UNSUPPORTED",
  "RESUME_TEXT_NOT_FOUND",
  "CAREER_MAP_NOT_FOUND",
  "NETWORK_ERROR",
  "TIMEOUT",
] as const;

/** Maps an API error (or a transport failure) on the /map flow to a human sentence and a next step. */
export function describeCareerMapError(input: ApiErrorInput): CareerMapErrorCopy {
  const code = input.code?.trim() || (input.status === 504 ? "TIMEOUT" : "UNKNOWN");
  const reason = input.reason ?? "";

  switch (code) {
    case "INVALID_BODY":
      return {
        code,
        title: "We could not read that request",
        message: `Check that your text is between ${CAREER_MAP_INPUT_MIN_CHARS} and ${formatCount(CAREER_MAP_INPUT_MAX_CHARS)} characters, then try again.`,
        action: "edit",
        actionLabel: "Edit my text",
      };
    case "CAREER_MAP_INPUT_TOO_SHORT":
      return {
        code,
        title: "There is not enough here to map yet",
        message: "Add your title, what you did most weeks and one thing you are proud of. A few lines is enough.",
        action: "edit",
        actionLabel: "Add more detail",
      };
    case "CAREER_MAP_RATE_LIMITED": {
      const seconds = typeof input.retryAfterSeconds === "number" && input.retryAfterSeconds > 0 ? input.retryAfterSeconds : 3600;
      return {
        code,
        title: "You have drawn several maps in a short time",
        message: `To keep the map free, each person gets a few per hour. You can draw another ${formatRetryAfter(seconds)}. Your text stays here.`,
        action: "wait",
        actionLabel: "Try again",
        retryAfterSeconds: seconds,
      };
    }
    case "OPENAI_CONFIG_MISSING":
      return {
        code,
        title: "The map engine is offline",
        message: "This is a problem on our side, not with your text. Try again in a few minutes.",
        action: "retry",
        actionLabel: "Try again",
      };
    case "CAREER_MAP_FAILED":
      if (/UNGROUNDED/i.test(reason)) {
        return {
          code,
          title: "We could not draw a map we trust",
          message:
            "Every skill on a map has to quote a line from your text, and this time too few did, so we threw the result away instead of showing you a guess. Add more detail about what you did, or try again.",
          action: "edit",
          actionLabel: "Add more detail",
        };
      }
      return {
        code,
        title: "We could not draw your map",
        message: "The model behind the map did not give us a usable answer. Nothing is wrong with your text. Try again in a minute.",
        action: "retry",
        actionLabel: "Try again",
      };
    case "CAREER_MAP_NOT_WORK":
      return {
        code,
        title: "This doesn't read like a job yet",
        message:
          "A career map is drawn from work you have done, and this text doesn't describe a job, so we didn't make one up. Tell us about a job: your title, what you did most weeks, and one thing you are proud of. Your text is still in the box.",
        action: "edit",
        actionLabel: "Edit my text",
      };
    case "RESUME_FILE_TOO_LARGE":
      return {
        code,
        title: "That file is too large",
        message: "We can read files up to 4 MB. Export a copy without images, or paste the text instead.",
        action: "upload",
        actionLabel: "Choose another file",
      };
    case "RESUME_EXTRACT_RATE_LIMITED": {
      const seconds = typeof input.retryAfterSeconds === "number" && input.retryAfterSeconds > 0 ? input.retryAfterSeconds : 600;
      return {
        code,
        title: "That is a lot of uploads in a few minutes",
        message: `You can upload another file ${formatRetryAfter(seconds)}. Pasting the text works right now.`,
        action: "paste",
        actionLabel: "Paste the text instead",
      };
    }
    case "RESUME_FILE_UNSUPPORTED":
      return {
        code,
        title: "We cannot read that kind of file",
        message: "Upload a PDF, a Word file (.docx) or plain text. Older .doc files need to be saved as .docx or PDF first.",
        action: "upload",
        actionLabel: "Choose another file",
      };
    case "RESUME_TEXT_NOT_FOUND":
      return {
        code,
        title: "We found no text in that file",
        message: "Scanned PDFs are pictures of a page, so there is nothing for us to read. Paste your résumé text instead.",
        action: "paste",
        actionLabel: "Paste my résumé",
      };
    case "CAREER_MAP_NOT_FOUND":
      return {
        code,
        title: "We could not find that map",
        message: "The link may be incomplete. You can draw a new map in 10 to 30 seconds.",
        action: "start-over",
        actionLabel: "Draw a new map",
      };
    case "NETWORK_ERROR":
      return {
        code,
        title: "We could not reach the server",
        message: "Check your connection and try again. Your text is still here.",
        action: "retry",
        actionLabel: "Try again",
      };
    case "TIMEOUT":
      return {
        code,
        title: "That took longer than we allow",
        message: "Nothing is wrong with your text. Try again; a shorter résumé is usually faster.",
        action: "retry",
        actionLabel: "Try again",
      };
    default:
      return {
        code,
        title: "Something went wrong on our side",
        message: "Your text is still here. Try again in a minute.",
        action: "retry",
        actionLabel: "Try again",
      };
  }
}

/** Email form on the result page. */
export function describeCareerMapEmailError(input: ApiErrorInput): string {
  switch (input.code) {
    case "INVALID_BODY":
      return "That email address does not look right. Check it and try again.";
    case "CAREER_MAP_NOT_FOUND":
      return "We could not find this map to save it. Reload the page and try again.";
    case "CAREER_MAP_NOT_OWNER":
      return "This map can only be saved from the browser it was made in. Open it there, or draw your own map.";
    case "CAREER_MAP_EMAIL_LOCKED":
      return "This map is already saved to another address or to an account.";
    case "NETWORK_ERROR":
      return "We could not reach the server. Check your connection and try again.";
    default:
      return "We could not save your email just now. Try again in a minute.";
  }
}

export function isLikelyEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

/**
 * Human sentence for a map stored with status "failed". `failureReason` is an
 * internal code (e.g. CAREER_MAP_INVALID_OUTPUT:UNGROUNDED) and is never shown raw.
 */
export function describeStoredFailure(failureReason: string | null | undefined): string {
  const reason = failureReason ?? "";
  if (/UNGROUNDED/i.test(reason)) {
    return "Every skill on a map has to quote a line from your text, and too few did. We threw the result away instead of showing you a guess.";
  }
  if (/NOT_WORK/i.test(reason)) {
    return "The text didn't describe a job, so there was nothing to map and we didn't make anything up. Tell us about a job: your title, what you did most weeks, and one thing you are proud of.";
  }
  if (/OPENAI_CONFIG_MISSING|OPENAI_API_KEY_MISSING/i.test(reason)) {
    return "The map engine was offline when you tried. That was a problem on our side, not with your text.";
  }
  if (/INVALID_OUTPUT/i.test(reason)) {
    return "The model gave us an answer we could not check, so we did not keep it.";
  }
  return "The model behind the map did not answer in time or returned an error. Nothing was wrong with your text.";
}

/**
 * How a map refers to the text it was drawn from. "your résumé" only when the
 * person uploaded a file; pasted or typed text is "what you wrote", because a
 * typed description of a job is not a résumé.
 */
export function careerMapSourceWords(source: CareerMapSource | null | undefined) {
  const resume = source === "upload";
  return {
    /** "Backed by 4 lines of ___", "Each row starts with a line from ___" */
    noun: resume ? "your résumé" : "what you wrote",
    /** Kicker: "Your career map · ___" */
    drawn: resume ? "drawn from your résumé" : "drawn from what you wrote",
    /** Label over each quote. */
    fromLabel: resume ? "From your résumé" : "From what you wrote",
    /** Heading over the gaps. */
    gapsHeading: resume ? "What your résumé doesn't show yet" : "What you wrote doesn't show yet",
  };
}

/**
 * "Backed by 2 lines of what you wrote". Pass the quotes that are actually
 * listed under the chip so the number and the list always agree. Repeated
 * quotes count once; no quotes means no chip (null).
 */
export function careerMapEvidenceLabel(quotes: readonly string[], noun: string): string | null {
  const count = new Set(quotes.map((quote) => quote.trim()).filter(Boolean)).size;
  if (count === 0) return null;
  return `Backed by ${count} ${count === 1 ? "line" : "lines"} of ${noun}`;
}

/** Label of the right-hand column on a person's own map: where the work can go, not what they do now. */
export const CAREER_MAP_DESTINATION_LABEL = "Becomes";

/** `?chip=<id>` on /map (set by an ad page's CTA): the starter chip to pre-apply, or null. */
export function starterChipFromParam(value: string | null | undefined): CareerMapStarterChip | null {
  if (typeof value !== "string" || !value.trim()) return null;
  return CAREER_MAP_STARTER_CHIPS.find((chip) => chip.id === value.trim()) ?? null;
}

/**
 * The starter chip /map pre-fills on mount: the `?chip=` one, except for the
 * upload flow and for visitors from an ad landing page (`from=lp`), who came
 * to map their own work and get an empty box with the page's placeholder.
 */
export function prefillStarterChip(input: { chip?: string | null; from?: string | null; startWithUpload?: boolean }): CareerMapStarterChip | null {
  if (input.startWithUpload || input.from === "lp") return null;
  return starterChipFromParam(input.chip);
}

/** Which ad page sent the visitor (`?lp=`) and which chip it pre-applied, for career_map_started. */
export function careerMapLandingContext(input: { lp?: string | null; chip?: string | null }): { lp: string | null; chip: string | null } {
  const lp = typeof input.lp === "string" ? input.lp.trim().slice(0, 80) : "";
  return {
    lp: lp && /^[A-Za-z0-9_-]+$/.test(lp) ? lp : null,
    chip: starterChipFromParam(input.chip)?.id ?? null,
  };
}
