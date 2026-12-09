import { clipText, type TutorFocusModule } from "@/lib/tutor-chat/learner-context";

/**
 * Suggested first messages for the tutor chat (2026-12-09). Deterministic:
 * built from the lesson the chat was opened from and the learner's target
 * title, with no model call, so they render with the page. Pure, unit tested.
 *
 * A starter only fills in words the learner can send; it never claims
 * anything about their progress.
 */

export type TutorStarterPrompt = {
  id: string;
  /** Short chip text. */
  label: string;
  /** The message that is sent when the chip is pressed. */
  prompt: string;
};

export const TUTOR_STARTER_PROMPT_MAX = 4;

export type TutorStarterInput = {
  module: Pick<TutorFocusModule, "id" | "kind" | "title" | "steps" | "skills" | "expectedOutput"> | null;
  /** The career map's target title, if the learner has a map. */
  targetTitle: string | null;
  /** The chat's project title, used when no lesson is open. */
  projectTitle?: string | null;
  /** The next module in the learner's course, used when no lesson is open. */
  nextModuleTitle?: string | null;
};

function roleWords(targetTitle: string | null): { asA: string; role: string; workOf: string } {
  const title = clipText(targetTitle, 80);
  if (!title) return { asA: "in my new role", role: "my new role", workOf: "the work of my new role" };
  const article = /^[aeiou]/i.test(title) ? "an" : "a";
  return { asA: `as ${article} ${title}`, role: title, workOf: `the work of ${article} ${title}` };
}

function firstSkill(module: TutorStarterInput["module"]): string | null {
  const skill = module?.skills?.[0];
  return skill ? clipText(skill, 60).toLowerCase() : null;
}

export function buildTutorStarterPrompts(input: TutorStarterInput): TutorStarterPrompt[] {
  const { asA, role, workOf } = roleWords(input.targetTitle);
  const prompts: TutorStarterPrompt[] = [];
  const module = input.module;

  if (module) {
    const title = clipText(module.title, 80);
    prompts.push({
      id: "explain-lesson",
      label: "Explain this lesson",
      prompt: `Explain "${title}" in plain words, with an example of how I'd use it ${asA}.`,
    });

    if (module.kind === "tutor" && module.steps.length) {
      prompts.push({
        id: "walk-first-step",
        label: "Walk me through step 1",
        prompt: `Walk me through step 1 of "${title}": ${clipText(module.steps[0], 90)}. What do I paste in, and what should I get back?`,
      });
    } else if (module.kind === "lab") {
      prompts.push({
        id: "do-it-in-lab",
        label: "How do I do this in the lab?",
        prompt: `How do I finish "${title}" in the Model Lab? Tell me the first thing to click or paste.`,
      });
    } else {
      prompts.push({
        id: "first-move",
        label: "What's my first move?",
        prompt: `What's the first thing I should do for "${title}", and how long will it take?`,
      });
    }

    prompts.push({
      id: "proof-for-role",
      label: "What proof do I need?",
      prompt: module.expectedOutput
        ? `This lesson ends with: ${clipText(module.expectedOutput, 140)} How would I show that to a hiring manager for ${role}?`
        : `What should I be able to show when I finish "${title}", and how would I explain it to a hiring manager for ${role}?`,
    });

    const skill = firstSkill(module);
    prompts.push({
      id: "interview-practice",
      label: "Practice an interview question",
      prompt: skill
        ? `Ask me one interview question for ${role} about ${skill}, then give me feedback on my answer.`
        : `Ask me one interview question for ${role} about this lesson, then give me feedback on my answer.`,
    });
    return prompts.slice(0, TUTOR_STARTER_PROMPT_MAX);
  }

  const next = clipText(input.nextModuleTitle, 80);
  prompts.push({
    id: "plan-this-week",
    label: "What should I do this week?",
    prompt: next
      ? `What should I focus on this week to move toward ${role}? My next module is "${next}".`
      : `What should I focus on this week to move toward ${role}?`,
  });
  prompts.push({
    id: "experience-to-proof",
    label: "Turn my experience into proof",
    prompt: `Which part of my past work could I turn into a small AI project that shows I can do ${workOf}?`,
  });
  const project = clipText(input.projectTitle, 80);
  if (project) {
    prompts.push({
      id: "project-next-step",
      label: "Help with my project",
      prompt: `I'm stuck on "${project}". What's the next concrete step?`,
    });
  }
  prompts.push({
    id: "explain-term",
    label: "Explain an AI term",
    prompt: `Explain one AI term I'll hear ${asA}, with an example from my field.`,
  });
  return prompts.slice(0, TUTOR_STARTER_PROMPT_MAX);
}
