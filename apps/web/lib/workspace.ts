import { practiceScope, buildStarter, starterSchema, type Background } from "./first-project";
import { z } from "zod";
import type { CareerMap } from "@aitutor/shared";

const base = z.string().max(240);
const chat = z.object({ q: z.string().max(1200), a: z.string().max(2500) });
export const projectSchema = z.object({
  title: base,
  starter: starterSchema.optional(),
  body: z.string().max(16000).default(""),
  included: z.boolean().default(false),
  role: base.default(""),
  task: z.string().max(1800).default(""),
  module: base.default(""),
  notes: z.array(z.string().max(3500)).max(40).default([]),
  chat: z.array(chat).max(30).default([]),
});
export const workspaceSchema = z
  .object({
    name: z.string().max(75).default(""),
    intro: z.string().max(450).default(""),
    items: z.array(projectSchema).max(40).default([]),
    active: z.number().int().min(0).max(39).default(0),
    samples: z.array(z.string().max(3000)).max(20).default([]),
    done: z.array(base).max(150).default([]),
    checked: z.array(base).max(800).default([]),
    social: z.string().max(8000).default(""),
    answers: z.array(z.number().int().min(1).max(5)).max(5).default([]),
    goal: base.default(""),
    focus: base.default(""),
    dismissed: z.boolean().default(false),
    theme: z.enum(["paper", "blue", "night"]).default("paper"),
    activity: z
      .array(z.object({ label: base, when: base }))
      .max(50)
      .default([]),
  })
  .strict();
export type Workspace = z.infer<typeof workspaceSchema>;
export type WorkProject = z.infer<typeof projectSchema>;
export function hasDraft(item: WorkProject) {
  if (!item.starter) return !!item.body.trim();
  // A punctuation change or a partial first word should not count as finishing the exercise.
  const letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const before = letters(item.starter.original);
  const after = letters(item.body);
  let start = 0,
    end = 0;
  while (start < after.length && after[start] === before[start]) start++;
  while (end < after.length - start && after.at(-1 - end) === before.at(-1 - end)) end++;
  return after.length - start - end >= 6;
}
export function publicSnapshot(w: Workspace) {
  return {
    name: w.name.trim(),
    intro: w.intro.trim(),
    theme: w.theme,
    items: w.items.filter((p) => p.included && hasDraft(p)).map((p) => ({ title: p.title, body: p.body })),
  };
}
export type Portfolio = ReturnType<typeof publicSnapshot>;
export function firstLesson(a: number[]) {
  if (a.length !== 5) return 4;
  if (a[3] <= 2) return 2;
  if (a[0] <= 2) return 0;
  if (a[1] <= 2) return 1;
  if (a[2] <= 2 && a[4] >= 3) return 3;
  return 4;
}
export function learnerMatch(map: CareerMap, context: Background = {}) {
  const scope = practiceScope(map.person.previousTitle, map.person.yearsExperience, context);
  return [map.primary, ...map.alternates].map((r, i) => ({
    id: r.titleId,
    scope,
    field: map.person.previousField,
    example: context.examples?.find((item) => item.titleId === r.titleId),
    title: r.postedTitle || r.titleId.replaceAll("-", " "),
    why: "summary" in r ? r.summary : r.reason,
    quote: r.whatCounted?.[0] || (!i ? map.translations?.[0]?.before : "") || "",
    gap: !i ? map.gaps?.[0]?.gap || "" : "",
    action: !i ? map.gaps?.[0]?.closeWith || "" : "",
    same: r.moveType === "same-title",
  }));
}
export type Match = ReturnType<typeof learnerMatch>[number];
export function firstProject(role: Match, quiz: Pick<Workspace, "goal" | "focus" | "answers">) {
  const starter = buildStarter(role, quiz, firstLesson(quiz.answers));
  // A changed brief gets its own progress and draft, even in a familiar role.
  let hash = 0;
  for (const c of JSON.stringify(starter)) hash = (Math.imul(31, hash) + c.charCodeAt(0)) | 0;
  return projectSchema.parse({ ...starter, module: "start-" + role.id + "-" + (hash >>> 0).toString(36) });
}
export const gates = {
  domain: {
    action: "Connect custom domain",
    title: "Use your own web address",
    text: "Your published site and future edits stay free. A plan lets you request help connecting a domain you own.",
  },
  training: {
    action: "Train my model",
    title: "Train a model on your writing",
    text: "A training run uses dedicated computing time. You can keep your samples and explore the comparison for free.",
  },
  verification: {
    action: "Request verification",
    title: "Have your work reviewed",
    text: "A plan lets you request a review of the evidence behind your project. Your project and build notes stay available.",
  },
  tutor: {
    action: "More replies",
    title: "You’ve used today’s five replies",
    text: "Keep editing for free. Replies reset at midnight UTC, or you can choose a plan for more today.",
  },
};
export type Gate = keyof typeof gates;

// Keep the previous version in the editor until the learner makes a further edit.
export function applySuggestion(before: string, line: string, mode: "append" | "replace") {
  const clean = line.trim();
  if (!clean || before.trim() === clean || (mode === "append" && before.includes(clean))) return null;
  const after = mode === "append" && before ? before + "\n\n" + clean : clean;
  return after.length <= 16000 ? after : null;
}

export function deliveryObservation(data: { id?: string; from?: string; last_event?: string }, id: string) {
  if (data.id !== id || !/@myaiskilltutor\.com>?\s*$/i.test(data.from || "")) return null;
  return (
    ["delivered", "opened", "clicked", "bounced", "complained"].find((key) => key === data.last_event) ?? null
  );
}

// A delivered or opened message can still receive a click later.
export function receiptPending(observed?: { event_type: string }[] | null) {
  return !observed?.some(({ event_type }) =>
    ["clicked", "bounced", "complained", "unsubscribed"].includes(event_type),
  );
}
