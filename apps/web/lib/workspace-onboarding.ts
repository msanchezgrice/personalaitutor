import { z } from "zod";
import { ASSESSMENT_QUIZ_QUESTIONS } from "./assessment-quiz";
import { firstLesson } from "./workspace";

export const goals = ["Find a new role", "Grow in my role", "Build a portfolio"] as const;
export const experienceYears = ["Under a year", "1–3 years", "3–5 years", "5–10 years", "10+ years"] as const;

export const submittedQuiz = z.object({
  goal: z.enum(goals),
  focus: z.string().max(120),
  answers: z.array(z.number().int().min(1).max(5)).max(5),
  skipped: z.boolean(),
}).strict().refine((x) => x.skipped || x.answers.length === ASSESSMENT_QUIZ_QUESTIONS.length,
  { message: "Finish the quiz or choose Skip." });

export const submittedOnboarding = z.object({
  role: z.string().max(95),
  years: z.union([z.literal(""), z.enum(experienceYears)]),
  quiz: submittedQuiz,
}).strict();

export function privateQuiz(input: z.infer<typeof submittedQuiz>) {
  return {
    version: 1,
    goal: input.goal,
    focus: input.focus,
    skipped: input.skipped,
    answers: input.answers.map((level, i) => ({
      id: ASSESSMENT_QUIZ_QUESTIONS[i].id,
      question: ASSESSMENT_QUIZ_QUESTIONS[i].question,
      level,
      choice: levels[i][level - 1],
    })),
    startingLesson: recs[firstLesson(input.skipped ? [] : input.answers)][0],
  };
}

export const levels = [
  ["Never", "Occasionally", "Weekly", "Most days", "Every day"],
  ["Rarely usable", "Sometimes", "About half the time", "Usually", "Almost always"],
  ["Not yet", "Tried a few steps", "One task with help", "One runs regularly", "Several, running weekly"],
  ["Not confident", "A little confident", "Fairly confident", "Confident", "Very confident"],
  ["None yet", "A rough draft", "One finished piece", "Several pieces", "A portfolio of them"],
];
export const recs = [
  ["How AI Models Actually Work", "Give AI a familiar task and decide what to keep in your hands."],
  ["Briefing AI Like a Colleague", "Specify an audience, a goal and a good example before you ask for a draft."],
  ["Checking AI Output", "Check one claim against your source before sharing a draft."],
  ["Using AI Safely at Work", "Before automating, decide what data to remove and where human review belongs."],
  ["A project in your field", "Put your skills to work in an assignment for your chosen role."],
];
