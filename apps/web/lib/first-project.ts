import { getFamily } from "@aitutor/shared";
import { z } from "zod";

// A proposed exercise is separate from evidence of the learner's actual work.
const line = (max: number) =>
  z
    .string()
    .trim()
    .min(5)
    .max(max)
    .refine((s) => !/[@<>\r\n]|https?:|www\.|\d{5}|\+?\d[\d ()-]{7,}\d/i.test(s));
export const practiceExample = z.object({
  titleId: z.string().max(100),
  title: line(90),
  question: line(180),
  proposal: line(260),
  check: line(220),
});
export type PracticeExample = z.infer<typeof practiceExample>;
export type Background = { years?: string; background?: string; examples?: PracticeExample[] };

const scopes = ["guided", "independent", "advanced", "leadership"] as const;
type Scope = (typeof scopes)[number];

// Scope is the kind of decision to practice, never a new job title or a claim about the learner.
export function practiceScope(title: string, duration: string | null, context: Background): Scope {
  const source = context.background || "";
  const role = [title, source.split("\n")[0].slice(0, 95)].join("\n");
  const leadership =
    /^(?:(?:senior|sr\.?|executive|managing|regional|global|product|marketing|sales|operations|finance|engineering|clinical|design|creative|hr|it|program|project)\s+){0,3}(?:head of |chief [\w -]{2,24} officer\b|c[etfoip]o\b|co-?founder\b|founder\b|general manager\b|vice president\b|vp\b|director\b)/i;
  const positions = source.split(/\n|\bi (?:am|was|became|served as) |\bpromoted to |\bworked as /i);
  if (positions.concat(title).some((s) => leadership.test(s.trim().replace(/^(an?|the) /i, ""))))
    return "leadership";
  const selected = source.match(/^(Under a year|[135]–\d+ years|10\+ years)$/im)?.[0];
  const years = context.years || selected || duration || source.match(/\b\d{1,2}\+? years?\b/i)?.[0] || "";
  if (/\b(?:junior|intern|trainee|apprentice|entry[ -]level)\b/im.test(role)) return "guided";
  if (
    /^(?:senior|sr\.?|staff (?:software |data )?engineer|lead|principal|supervisor|manager)\b/im.test(role) ||
    parseInt(years, 10) >= 5
  )
    return "advanced";
  if (years === "Under a year" || parseInt(years, 10) < 3) return "guided";
  return "independent";
}
const guidance = {
  guided: {
    badge: "Guided practice",
    lesson: "Check one detail",
    coach: "Find one assumption in the example. Write who you would ask to confirm it before you act.",
    prompt: "Which detail should I verify first, and with whom?",
    step: "I would ask a teammate to check one example with me before I use this approach.",
  },
  independent: {
    badge: "Independent practice",
    lesson: "Test a recommendation",
    coach: "Choose a next step. Add one piece of evidence that would tell you whether it worked.",
    prompt: "What evidence would support my next step?",
    step: "I would try this on one case first and compare it with the usual approach.",
  },
  advanced: {
    badge: "Advanced practice",
    lesson: "Find the exception",
    coach:
      "Look for a case where this approach breaks down. Add a condition that would make you change course.",
    prompt: "Which exception would change my recommendation?",
    step: "I would test an edge case before recommending a change to the usual process.",
  },
  leadership: {
    badge: "Leadership practice",
    lesson: "Decide what to prioritize",
    coach: "Name the trade-off. Add a rule for when to invest further and when to switch to the alternative.",
    prompt: "What evidence would make me reverse this decision?",
    step: "I would compare the cost of changing the process across teams with the cost of leaving it alone.",
  },
};
const skills = [
  ["Brief the AI", "Tell the tutor who will read this and ask it to point out one assumption."],
  [
    "Define a useful answer",
    "Give the tutor a reader and a constraint. Check whether its suggestion respects both.",
  ],
  [
    "Check the evidence",
    "Ask the tutor to separate facts from guesses. Verify one claim yourself before using it.",
  ],
  [
    "Set a review point",
    "Use a fictional example. Ask the tutor where a person should review the result before anyone acts.",
  ],
  ["", "Ask AI to argue for the other option. Keep only the suggestions you could defend yourself."],
];

export const starterSchema = z.object({
  scope: z.enum(scopes),
  badge: z.string().max(60),
  lesson: z.string().max(120),
  question: z.string().max(240),
  coach: z.string().max(280),
  prompt: z.string().max(160),
  skill: z.string().max(240),
  focus: z.string().max(240),
  goal: z.string().max(240),
  original: z.string().max(1200),
});
type Role = {
  id: string;
  title: string;
  quote: string;
  scope: Scope;
  example?: PracticeExample;
  field: string;
};
export function buildStarter(role: Role, quiz: { goal: string; focus: string }, skillIndex: number) {
  const guide = guidance[role.scope];
  const [skillTitle, technique] = skills[skillIndex];
  const lens =
    quiz.goal === "Find a new role"
      ? "Practice explaining your choice in an interview."
      : quiz.goal === "Build a portfolio"
        ? "Help a reader follow your reasoning."
        : "Prepare for a team review.";
  const skill = lens + " " + technique;
  const lesson = skillTitle ? skillTitle + " · " + guide.lesson : guide.lesson;
  // Older maps have grounded quotes and the catalog's human-edited work examples.
  // Select the closest real task instead of relying on a shared course index.
  let example = role.example;
  if (!example) {
    const words = new Set((quiz.focus + " " + role.quote).toLowerCase().match(/[a-z]{4,}/g));
    const tasks = getFamily(role.id)?.taskVocabulary || [];
    const score = (s: string) =>
      (s.toLowerCase().match(/[a-z]{4,}/g) || []).filter((w) => words.has(w)).length;
    const task = tasks.reduce(
      (best, t) => (score(t.then + " " + t.postedAs) > score(best.then + " " + best.postedAs) ? t : best),
      tasks[0],
    );
    const topic = task?.postedAs || role.title;
    const field = role.field ? " in " + role.field : "";
    example = {
      titleId: role.id,
      title: topic.charAt(0).toUpperCase() + topic.slice(1),
      question: ("Which part of " + topic + field + " would you ask AI to help with?").slice(0, 240),
      proposal: "For " + topic + ", I would start with a de-identified example. " + guide.step,
      check:
        task?.whatChanged ||
        "Compare the draft with the source and flag anything that needs a human decision.",
    };
  }
  const original = [example.question, example.proposal, example.check].join("\n\n");
  const starter = {
    scope: role.scope,
    badge: guide.badge,
    lesson,
    skill,
    coach: guide.coach,
    question: example.question,
    prompt: guide.prompt,
    original,
    focus: quiz.focus.trim(),
    goal: quiz.goal,
  };
  return {
    title: example.title.slice(0, 200),
    role: role.id,
    task: example.question + " " + guide.coach,
    body: original,
    starter,
  };
}
