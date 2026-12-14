import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { EXAMPLE_CAREER_MAP, buildCareerMapRecoveryEmail } from "@aitutor/shared";
import { shouldPersistClientFunnelEvent } from "../../apps/web/lib/funnel-events";
import { buildCareerMapEmail } from "../../apps/web/lib/career-map/email";
const read = (p: string) => readFileSync("apps/web/" + p, "utf8");
test("both emails open the workspace and the reminder keeps the promised exercise", () => {
  const first = buildCareerMapEmail({ map: EXAMPLE_CAREER_MAP, mapUrl: "https://www.myaiskilltutor.com/map/example" });
  const next = buildCareerMapRecoveryEmail({
    map: EXAMPLE_CAREER_MAP,
    baseUrl: "https://www.myaiskilltutor.com",
    mapToken: "example",
    unsubscribeUrl: "https://www.myaiskilltutor.com/unsubscribe",
    touch: 1,
  });
  for (const [i, message] of [first, next].entries()) {
    expect(message.text).toContain("/workspace?");
    if (i === 1) expect(message.html).toContain("task=2");
    expect(message.text).toContain("utm_source=email");
    expect(message.text).not.toMatch(/billing_resume|\$99/);
  }
});
test("all practice steps persist without draft text", () => {
  for (const name of [
    "offered",
    "role_changed",
    "started",
    "answered",
    "feedback",
    "revised",
    "completed",
    "downloaded",
    "save_clicked",
    "saved",
    "returned",
    "upgrade_clicked",
    "email_landed",
    "email_engaged",
    "deleted",
    "error",
  ])
    expect(shouldPersistClientFunnelEvent("practice_" + name), name).toBe(true);
});
test("the workspace is the unpaid home and practice reminders require permission", () => {
  expect(read("components/career-map/career-map-result.tsx")).toContain("/workspace?step=goal");
  expect(read("app/dashboard/page.tsx")).toContain('redirect("/workspace")');
  expect(read("lib/career-map/recovery.ts")).toContain('eq("practice_reminder", true)');
});
test("each job family has three answer-key tasks and rejects invalid submissions", async () => {
  const m = await import("../../apps/web/lib/practice");
  for (const track of m.tracks) {
    expect(track.tasks.length).toBeGreaterThanOrEqual(3);
    for (const task of track.tasks) {
      expect(new Set(task.options).size).toBe(3);
      expect(task.options[task.answer]).toBeTruthy();
      expect(task.draft.split(" ").length).toBeLessThan(60);
    }
  }
  expect(m.trackFor("retail-sales-associate")).not.toBe(m.trackFor("data-analyst"));
  expect(m.validWork({ role: "../../fake", task: 8, text: "x" })).toBeNull();
  expect(m.validWork({ role: "data-analyst", task: 1, text: "A corrected result." })).toBeTruthy();
});

test("free onboarding emails always lead to a real exercise, with paid emails separate", async () => {
  const { buildLifecycleEmail } = await import("@aitutor/shared");
  for (const [i, key] of (["welcome", "day_1_next_steps", "day_2_follow_up"] as const).entries()) {
    const mail = buildLifecycleEmail({
      key,
      baseUrl: "https://www.myaiskilltutor.com",
      learnerName: "Test",
      learnerHandle: "test",
      moduleCta: {
        title: "Paid module",
        buttonLabel: "Open",
        helperText: "Start here",
        href: "https://www.myaiskilltutor.com/dashboard",
      },
      freePracticeUrl: "https://www.myaiskilltutor.com/workspace?step=" + (i + 1),
    });
    expect(mail.text.includes("/workspace?step=" + (i + 1))).toBe(true);
    expect(mail.html).toContain("Open my workspace");
  }
});
test("work is scoped to the account and can be removed", async () => {
  const { practiceWork } = await import("../../apps/web/lib/practice-store");
  const brief = { role: "data-analyst", task: 2, text: "Private example" };
  await practiceWork("local-a", brief);
  expect(await practiceWork("local-a")).toEqual([brief]);
  expect(await practiceWork("local-b")).toEqual([]);
  await practiceWork("local-b", brief, true);
  expect(await practiceWork("local-a")).toEqual([brief]);
  await practiceWork("local-a", brief, true);
  expect(await practiceWork("local-a")).toEqual([]);
});
test("a cosmetic edit cannot count as a completed revision", async () => {
  const practice = await import("../../apps/web/lib/practice");
  expect(typeof practice.isRevision).toBe("function");
  const t = practice.tracks[0].tasks[0];
  expect(practice.isRevision(t, t.options[t.answer] + "!")).toBe(false);
  expect(practice.isRevision(t, "ok")).toBe(false);
  expect(practice.isRevision(t, t.options[t.answer] + " " + t.next)).toBe(true);
});
test("assessment offers practice before the account ask", () => {
  const page = read("app/assessment/report/[token]/page.tsx");
  expect(page.includes('href="/workspace?from=assessment"')).toBe(true);
});
