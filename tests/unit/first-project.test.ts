import { expect, test } from "vitest";
import { CAREER_ROLE_FAMILIES, EXAMPLE_CAREER_MAP } from "@aitutor/shared";
import * as workspace from "@/lib/workspace";
import { shouldPersistClientFunnelEvent } from "@/lib/funnel-events";
const { learnerMatch, publicSnapshot, workspaceSchema } = workspace;
const example = {
  titleId: "product-manager",
  title: "A better first booking",
  question: "Should patients see appointment times before creating an account?",
  proposal: "I would test showing open slots early so patients can decide whether to sign up.",
  check: "Compare completed bookings and cancellations across the two flows.",
};
const pm = {
  ...EXAMPLE_CAREER_MAP,
  person: {
    ...EXAMPLE_CAREER_MAP.person,
    previousTitle: "Product Manager",
    previousField: "Healthcare",
    yearsExperience: null,
  },
  primary: {
    ...EXAMPLE_CAREER_MAP.primary,
    titleId: example.titleId,
    postedTitle: "Product Manager",
    whatCounted: ["led the booking team"],
  },
};
const preferences = { focus: "Onboarding experiments", goal: "Grow in my role", answers: [5, 4, 5, 4, 5] };
const background = "I was Head of Product and a General Manager. I led the booking team.";
const match = () => learnerMatch(pm, { background, years: "10+ years", examples: [example] })[0];
test("professional seniority is independent of AI experience and handles incomplete work histories", () => {
  const scope = (background: string, years = "") => learnerMatch(pm, { background, years })[0].scope;
  expect(scope(background, "10+ years")).toBe("leadership");
  expect(scope("Assisted the director and scheduled the VP’s meetings", "Under a year")).toBe("guided");
  expect(scope("Senior technician", "1–3 years")).toBe("advanced");
  expect(scope("Analyst", "10+ years")).toBe("advanced");
  expect(scope("Analyst", "3–5 years")).toBe("independent");
  expect(scope("")).toBe("independent");
  expect(scope("Intern", "Under a year")).toBe("guided");
});
test("all four matches use their own examples by id and private evidence stays out of the editable text", () => {
  const role = match();
  expect(role.example).toEqual(example);
  expect(learnerMatch(pm, { examples: [example] })[1].example).toBeUndefined();
  const item = workspace.firstProject(role, preferences);
  expect(item.title).toBe(example.title);
  expect(item.body).toContain(example.proposal);
  expect(item.body).toContain(example.check);
  expect(item.body).not.toMatch(/booking team|Onboarding experiments|Maya/);
  expect(item.starter?.question).toBe(example.question);
  expect(item.starter?.coach).toMatch(/trade.off|priorit|invest/i);
  expect(item.task).toContain(example.question);
  expect(item.starter?.focus).toBe(preferences.focus);
  expect(item.starter?.prompt).toMatch(/change|reverse|reconsider/i);
  const novice = workspace.firstProject(role, { ...preferences, answers: [1, 1, 1, 1, 1] });
  expect(novice.starter?.lesson).not.toBe(item.starter?.lesson);
  expect(novice.starter?.coach).toEqual(item.starter?.coach);
  expect(novice.starter?.lesson).toMatch(/check/i);
  expect(novice.module).not.toBe(item.module);
});
test("every catalog family has a distinct task for old maps, with differing beginner and senior guidance", () => {
  expect(workspace.firstProject).toBeTypeOf("function");
  const modules = new Set();
  for (const family of CAREER_ROLE_FAMILIES) {
    const role = {
      ...match(),
      id: family.id,
      title: family.headline,
      example: undefined,
      quote: family.taskVocabulary[0].then,
    };
    const starter = workspace.firstProject(
      { ...role, scope: "guided" },
      { ...preferences, focus: "", answers: [] },
    );
    const experienced = workspace.firstProject(
      { ...role, scope: "advanced" },
      { ...preferences, focus: "", answers: [] },
    );
    expect(starter.body, family.id).toContain(family.taskVocabulary[0].postedAs);
    expect(starter.task).not.toMatch(/Work sample|undefined/);
    expect(starter.starter?.coach).not.toEqual(experienced.starter?.coach);
    expect(starter.body).not.toEqual(experienced.body);
    expect(starter.starter?.lesson).not.toEqual(experienced.starter?.lesson);
    expect(workspaceSchema.safeParse({ items: [starter, experienced] }).success, family.id).toBe(true);
    modules.add(starter.module);
  }
  expect(modules.size).toBe(CAREER_ROLE_FAMILIES.length);
});
test("an untouched example is never learner work, even after import or whitespace edits", () => {
  expect(workspace.firstProject).toBeTypeOf("function");
  const item = workspace.firstProject(match(), preferences);
  const w = workspaceSchema.parse({ items: [{ ...item, body: item.body + "  ", included: true }] });
  expect(publicSnapshot(w).items).toEqual([]);
  w.items[0].body += "I would stop if more people cancel.";
  expect(publicSnapshot(w).items).toEqual([{ title: item.title, body: w.items[0].body }]);
  expect(JSON.stringify(publicSnapshot(w))).not.toContain(preferences.focus);
  expect(workspaceSchema.parse({ items: [{ title: "Prior work", body: "untouched" }] }).items[0].body).toBe(
    "untouched",
  );
});
test("tracks opening a starter separately from making a personal edit", () => {
  expect(shouldPersistClientFunnelEvent("workspace_starter_opened")).toBe(true);
  expect(shouldPersistClientFunnelEvent("workspace_starter_edited")).toBe(true);
});

import { createCareerMapRecord, completeCareerMapRecord, findCareerMapByToken } from "@/lib/career-map/store";
import { toCareerMapView, toCareerMapVisitorView } from "@aitutor/shared";
test("private training survives the owner reload but never reaches a shared map", async () => {
  const record = await createCareerMapRecord({
    source: "describe",
    inputText: background,
    onboarding: {
      role: "Product Manager",
      years: "10+ years",
      quiz: { ...preferences, goal: "Grow in my role", skipped: false },
    },
  });
  await completeCareerMapRecord({
    id: record.id,
    map: pm,
    model: "fixture",
    examples: [example],
    onboarding: record.onboarding,
  });
  const row = await findCareerMapByToken(record.token);
  expect(row?.onboarding?.quiz?.focus).toBe(preferences.focus);
  expect(row?.onboarding?.examples).toEqual([example]);
  for (const view of [toCareerMapView(row!), toCareerMapVisitorView(row!)]) {
    expect(JSON.stringify(view)).not.toContain(example.proposal);
    expect(JSON.stringify(view)).not.toContain(preferences.focus);
  }
});
test("seniority follows the role and stated duration without treating coworkers as the learner", () => {
  const level = (background: string) => learnerMatch(pm, { background })[0].scope;
  expect(level("Product Manager\n5–10 years\nI partner with the CEO.")).toBe("advanced");
  expect(level("Operations coordinator\nUnder a year\nI report to the director.")).toBe("guided");
  expect(level("Staff nurse\n1–3 years\nHospital practice.")).toBe("guided");
  expect(level("Staff Software Engineer\nI design payment systems.")).toBe("advanced");
  expect(level("Junior analyst\nI maintain a report.")).toBe("guided");
  expect(level("I was a VP of Finance and led a regional team.")).toBe("leadership");
});
test("a lesson needs more than a stray keystroke and the goal changes the tutor exercise", () => {
  const item = workspace.firstProject(match(), preferences);
  expect(workspace.hasDraft({ ...item, body: item.body + "!" })).toBe(false);
  expect(workspace.hasDraft({ ...item, body: item.body + " I would monitor cancellations." })).toBe(true);
  const switcher = workspace.firstProject(match(), { ...preferences, goal: "Find a new role" });
  expect(switcher.starter?.skill).not.toEqual(item.starter?.skill);
  expect(switcher.starter?.skill).toMatch(/interview/i);
});
