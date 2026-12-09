import { clipText } from "@/lib/tutor-chat/learner-context";
import { coachTargetRole, type TutorCoachContext } from "@/lib/tutor/coach-context";

/**
 * Structured coaching modes for the AI Tutor Chat (Wave 2, 2026-12-09).
 *
 * Four one-click modes, tailored to the learner's Career Map:
 *  1. mock_interview   — 5-question hiring-manager interview + scorecard
 *  2. resume_rewriter  — real legacy bullets → AI-era impact bullets, no invented numbers
 *  3. skill_gap_drill  — 10-minute hands-on drill on gap #1
 *  4. proof_cobuilder  — architect the workflow / data / metrics of their proof tool
 *
 * How a mode stays on across turns without new client plumbing:
 *  - each chip sends a message that starts with a fixed opener
 *    ("Mock interview: …"), which the server recognises;
 *  - while in a mode the tutor starts every reply with a fixed header line
 *    ("Mock Interview · Question 2 of 5"), so even after the opener scrolls
 *    out of the 8-turn history window the server still sees the mode;
 *  - a finishing header ("… · Scorecard" / "… · Wrap-up") or a reply without
 *    a header ends the mode.
 * An explicit `coachingMode` in the request body wins over detection.
 *
 * Pure (no I/O); unit tested in tests/unit/chat-coaching-modes.test.ts.
 */

export const COACHING_MODE_IDS = ["mock_interview", "resume_rewriter", "skill_gap_drill", "proof_cobuilder"] as const;
export type CoachingModeId = (typeof COACHING_MODE_IDS)[number];

type ModeDefinition = {
  id: CoachingModeId;
  /** Chip label. */
  label: string;
  /** Font Awesome icon class for the chip. */
  icon: string;
  /** The fixed message opener the chip sends (detected case-insensitively). */
  opener: string;
  /** The fixed reply header the tutor starts each in-mode reply with. */
  header: string;
};

export const COACHING_MODES: Record<CoachingModeId, ModeDefinition> = {
  mock_interview: { id: "mock_interview", label: "Mock Interview", icon: "fa-user-tie", opener: "Mock interview:", header: "Mock Interview" },
  resume_rewriter: { id: "resume_rewriter", label: "Résumé Bullet Rewriter", icon: "fa-file-pen", opener: "Rewrite my résumé bullets:", header: "Résumé Rewriter" },
  skill_gap_drill: { id: "skill_gap_drill", label: "Skill-Gap Drill", icon: "fa-dumbbell", opener: "Skill-gap drill:", header: "Skill-Gap Drill" },
  proof_cobuilder: { id: "proof_cobuilder", label: "Live Proof Tool Co-Builder", icon: "fa-screwdriver-wrench", opener: "Co-build my proof tool:", header: "Proof Co-Builder" },
};

export function isCoachingModeId(value: unknown): value is CoachingModeId {
  return typeof value === "string" && (COACHING_MODE_IDS as readonly string[]).includes(value);
}

/** Lowercase, accents folded, so "Resume" and "Résumé" both match. */
function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** The mode a message opener starts, if any. */
export function coachingModeFromOpener(message: string | null | undefined): CoachingModeId | null {
  const text = fold(String(message ?? ""));
  if (!text) return null;
  for (const mode of Object.values(COACHING_MODES)) {
    if (text.startsWith(fold(mode.opener))) return mode.id;
  }
  return null;
}

const FINISH_WORDS = /^(scorecard|wrap-up|wrap up|done)\b/;

/**
 * Reads an in-mode reply header ("Mock Interview · Question 2 of 5").
 * Returns the mode and whether the header marks the end of the mode.
 */
export function coachingModeFromReplyHeader(reply: string | null | undefined): { mode: CoachingModeId; finished: boolean } | null {
  const firstLine = fold(String(reply ?? "").split("\n")[0] ?? "").replace(/^(?:my ai skill tutor|ai tutor)\s*:\s*/, "");
  if (!firstLine) return null;
  for (const mode of Object.values(COACHING_MODES)) {
    const header = fold(mode.header);
    if (!firstLine.startsWith(header)) continue;
    const rest = firstLine.slice(header.length).trim();
    if (rest && !/^[·•\-–—|:]/.test(rest)) continue;
    const after = rest.replace(/^[·•\-–—|:]\s*/, "");
    return { mode: mode.id, finished: FINISH_WORDS.test(after) };
  }
  return null;
}

export type CoachingTurn = { role: "user" | "assistant"; text: string };

/**
 * The active coaching mode for this request. Order: explicit body field, the
 * current message's opener, then the newest-first history scan (a mode opener
 * or an unfinished in-mode reply header keeps the mode; a finished header or a
 * reply without a header ends it).
 */
export function detectCoachingMode(input: {
  explicit?: string | null;
  message: string;
  history?: CoachingTurn[];
}): CoachingModeId | null {
  if (isCoachingModeId(input.explicit)) return input.explicit;
  const fromMessage = coachingModeFromOpener(input.message);
  if (fromMessage) return fromMessage;
  const history = input.history ?? [];
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const turn = history[index];
    if (!turn || !turn.text) continue;
    if (turn.role === "assistant") {
      const header = coachingModeFromReplyHeader(turn.text);
      if (!header || header.finished) return null;
      return header.mode;
    }
    const opener = coachingModeFromOpener(turn.text);
    if (opener) return opener;
  }
  return null;
}

// --- chips ----------------------------------------------------------------------------

export type CoachingModeChip = {
  id: CoachingModeId;
  label: string;
  icon: string;
  /** One-line description for the chip's title/tooltip. */
  description: string;
  /** The message sent when the chip is pressed (starts with the mode opener). */
  prompt: string;
};

function article(word: string): string {
  return /^[aeiou]/i.test(word) ? "an" : "a";
}

/** The four mode chips, worded for the learner's own target role, gap and proof project. */
export function buildCoachingModeChips(context: TutorCoachContext | null | undefined): CoachingModeChip[] {
  const role = coachTargetRole(context);
  const roleText = role ? clipText(role, 70) : null;
  const gap = context?.gaps?.[0]?.gap ? clipText(context.gaps[0].gap, 110).replace(/[.;]+$/, "") : null;
  const proof = context?.proofProjectTitle ? clipText(context.proofProjectTitle, 90) : null;
  const hasResumeLines = Boolean(context?.resumeLines?.length);

  return [
    {
      ...pick("mock_interview"),
      description: roleText ? `5 tough hiring-manager questions for ${roleText}, then a scorecard.` : "5 tough hiring-manager questions, then a scorecard.",
      prompt: roleText
        ? `${COACHING_MODES.mock_interview.opener} Run a realistic 5-question hiring-manager interview for ${article(roleText)} ${roleText} role, one question at a time, with tough follow-ups and a scorecard at the end.`
        : `${COACHING_MODES.mock_interview.opener} Run a realistic 5-question hiring-manager interview for the AI role I'm targeting, one question at a time, with tough follow-ups and a scorecard at the end.`,
    },
    {
      ...pick("resume_rewriter"),
      description: "Your real bullets, rewritten as AI-era impact. No invented numbers.",
      prompt: hasResumeLines
        ? `${COACHING_MODES.resume_rewriter.opener} Rewrite the résumé lines quoted in my Career Map into AI-era impact bullets${roleText ? ` for ${roleText}` : ""}. Don't invent numbers — use [add your metric] where a metric belongs.`
        : `${COACHING_MODES.resume_rewriter.opener} I'll paste 2-3 of my résumé bullets next. Rewrite them into AI-era impact bullets${roleText ? ` for ${roleText}` : ""} without inventing numbers — use [add your metric] where a metric belongs.`,
    },
    {
      ...pick("skill_gap_drill"),
      description: gap ? `10-minute hands-on drill on: ${gap}.` : "10-minute hands-on drill on your #1 skill gap.",
      prompt: gap
        ? `${COACHING_MODES.skill_gap_drill.opener} Run a 10-minute hands-on drill on my #1 skill gap: ${gap}.`
        : `${COACHING_MODES.skill_gap_drill.opener} Run a 10-minute hands-on drill on the #1 skill gap for the AI role I'm targeting.`,
    },
    {
      ...pick("proof_cobuilder"),
      description: proof ? `Architect the workflow, data and metrics for "${proof}".` : "Architect the workflow, data and metrics for your Sandbox proof tool.",
      prompt: proof
        ? `${COACHING_MODES.proof_cobuilder.opener} Help me architect the exact workflow, sample data and success metrics for my proof tool "${proof}" in the Sandbox.`
        : `${COACHING_MODES.proof_cobuilder.opener} Help me architect the exact workflow, sample data and success metrics for a live proof tool in the Sandbox that shows I can do the AI role I'm targeting.`,
    },
  ];
}

function pick(id: CoachingModeId): Pick<CoachingModeChip, "id" | "label" | "icon"> {
  const mode = COACHING_MODES[id];
  return { id: mode.id, label: mode.label, icon: mode.icon };
}

// --- prompt instructions --------------------------------------------------------------

const SHARED_MODE_RULES = [
  "Write plain text only: no markdown headings, bold, tables or code fences. Short lines and numbered lists are fine.",
  "Keep each reply under about 180 words. Ask at most one question per reply, then stop and wait for the learner.",
  "If the learner asks to stop or switch, end the mode: reply normally, without the header line.",
];

function headerRule(id: CoachingModeId, example: string, finish: string): string {
  const header = COACHING_MODES[id].header;
  return `Start EVERY reply in this mode with a first line that begins exactly "${header} · " (for example "${header} · ${example}"). Use "${header} · ${finish}" as the first line of the final reply.`;
}

/** The instructions for the active mode, worded for the learner's Career Map. Empty for no mode. */
export function buildCoachingModeInstructions(mode: CoachingModeId | null, context: TutorCoachContext | null | undefined): string[] {
  if (!mode) return [];
  const role = coachTargetRole(context) ?? "the AI role they are targeting (ask them first if you don't know it)";
  const gap = context?.gaps?.[0];
  const proof = context?.proofProjectTitle;
  const lines: string[] = [`## Coaching mode: ${COACHING_MODES[mode].label}`];

  if (mode === "mock_interview") {
    lines.push(
      `Act as a demanding but fair hiring manager interviewing the learner for ${role}.`,
      headerRule("mock_interview", "Question 1 of 5", "Scorecard"),
      "Ask exactly 5 questions, one per reply, in this order: (1) walk me through how your background prepares you for this role, citing one of their quoted résumé lines (R1, R2...); (2) a hands-on question on their top skill gap" +
        (gap ? ` (${gap.gap})` : "") +
        "; (3) a judgment scenario where an AI system gets something wrong and they must decide what a human reviews; (4) how they would measure whether an AI workflow is working; (5) walk me through your proof project" +
        (proof ? ` (${proof})` : "") +
        " and the trade-offs you made.",
      "After each answer: if it is vague or has no example, ask ONE tough follow-up (keep the same question number). Otherwise give one line of feedback (one strength, one fix) and ask the next question.",
      "After the answer to question 5, send the Scorecard: rate 1-5 on Role story & fit, AI judgment, Specificity & evidence, Communication, each with one sentence of evidence from their answers; then their top 2 fixes; then one stronger rewrite of their weakest answer using only facts they gave (use [add your metric] for missing numbers).",
      "Never answer the questions for them or invent their experience.",
    );
  } else if (mode === "resume_rewriter") {
    lines.push(
      `Rewrite the learner's real résumé bullets into AI-era impact statements aimed at ${role}.`,
      headerRule("resume_rewriter", "Bullet 1", "Wrap-up"),
      context?.resumeLines?.length
        ? "Start from their quoted résumé lines (R1, R2...) unless they paste others. Do at most 3 bullets per reply."
        : "They have no quoted résumé lines yet: ask them to paste 2-3 real bullets before rewriting anything.",
      "For each bullet write: Original: <their exact words> / Rewrite: <strong verb + what they did + the AI-era skill it shows + impact> / Why it maps: <one line tying it to the role>.",
      "NEVER invent numbers, percentages, dollar amounts, team sizes, tools or outcomes. Put [add your metric] (or [add tool], [add scope]) wherever a fact is missing, and ask them for it.",
      "Close with a Wrap-up only when they say the bullets are done: list the final bullets and the placeholders they still need to fill.",
    );
  } else if (mode === "skill_gap_drill") {
    lines.push(
      gap
        ? `Run a 10-minute, hands-on drill on their #1 mapped skill gap: "${gap.gap}". The map suggests closing it with: ${gap.closeWith}.`
        : "Run a 10-minute, hands-on drill on their #1 skill gap. If you don't know it, ask which gap to drill first.",
      headerRule("skill_gap_drill", "Step 1 of 4 (about 2 min)", "Wrap-up"),
      `Use 4 short steps, each a concrete task they do now with an everyday AI tool, framed in their own field and aimed at ${role}. Give a clear pass check for each step.`,
      "Wait for them to paste their result, check it against the pass check, give one specific improvement, then move to the next step.",
      "In the Wrap-up say what they just proved, the one artifact to save as proof (e.g. for their Build Log), and the next drill to do.",
    );
  } else if (mode === "proof_cobuilder") {
    lines.push(
      proof
        ? `Co-architect the learner's live proof tool for the Sandbox, based on their proof project "${proof}", so it shows they can do ${role}.`
        : `Co-architect a live proof tool for the Sandbox that shows they can do ${role}.`,
      headerRule("proof_cobuilder", "1 of 6: User & job", "Wrap-up"),
      "Work through 6 parts, one per reply: (1) user & job-to-be-done, (2) inputs and a small sample dataset (fake or anonymised only, never confidential employer data), (3) workflow steps and the exact AI prompt, (4) output format, (5) success metrics with before/after placeholders like [add your baseline], (6) human-review guardrails and a 60-second demo script.",
      "Use their translated skills and résumé lines to make it specific to work they really did. Propose a concrete draft for each part and ask one question to refine it.",
      "The Wrap-up is a compact spec they can paste into the Sandbox builder.",
    );
  }
  return [...lines, ...SHARED_MODE_RULES, ""];
}
