import { expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { shouldPersistClientFunnelEvent } from "../../apps/web/lib/funnel-events";
import { EXAMPLE_CAREER_MAP } from "@aitutor/shared";
import { buildCareerMapEmail } from "../../apps/web/lib/career-map/email";
import { buildCareerMapRecoveryEmail } from "@aitutor/shared";

test("the first visit reaches a full course and dashboard with help before an offer", () => {
  const source = readFileSync("apps/web/app/workspace/workspace.tsx", "utf8");
  expect(source).toContain("How does this work?");
  expect(source).toContain("Start project");
  expect(source).toContain("Open my free workspace");
  expect(source).toContain("ASSESSMENT_QUIZ_QUESTIONS");
  expect(source).not.toContain("Maya Ortiz");
});
test("measure distinct free activation, first visit, help, persistence and intent", () => {
  for (const event of [
    "started",
    "goal",
    "answered",
    "lesson_recommended",
    "matched",
    "role_selected",
    "opened",
    "help_opened",
    "help_dismissed",
    "draft_saved",
    "returned",
    "tutor_reply",
    "applied",
    "lesson_completed",
    "published",
    "unpublished",
    "gate_viewed",
    "gate_dismissed",
    "plans_viewed",
    "email_requested",
    "email_return",
    "error",
  ])
    expect(shouldPersistClientFunnelEvent("workspace_" + event), event).toBe(true);
});
test("both map emails route into real work without a price", () => {
  for (const m of [
    buildCareerMapEmail({ map: EXAMPLE_CAREER_MAP, mapUrl: "https://www.myaiskilltutor.com/map/example" }),
    buildCareerMapRecoveryEmail({
      map: EXAMPLE_CAREER_MAP,
      baseUrl: "https://www.myaiskilltutor.com",
      mapToken: "example",
      unsubscribeUrl: "https://www.myaiskilltutor.com/unsubscribe",
      touch: 1,
    }),
  ]) {
    expect(m.text).toContain("/workspace");
    expect(m.text).not.toMatch(/\$99|trial|checkout|billing_resume/i);
  }
});
test("signed-out entrances do not show price or redirect to a subscription", () => {
  for (const path of [
    "components/landing/landing-page.tsx",
    "app/lp/[slug]/page.tsx",
    "app/sign-up/sign-up-map-panel.tsx",
    "components/career-map/career-map-result.tsx",
  ]) {
    const src = readFileSync("apps/web/" + path, "utf8");
    expect(src, path).not.toMatch(/<PricingPlans |\$99|>Start a trial|<PracticeLaunch /);
  }
});

import { workspaceSchema, publicSnapshot, firstLesson, learnerMatch } from "../../apps/web/lib/workspace";
test("private records never ride along with a portfolio", () => {
  const state = workspaceSchema.parse({
    name: "Ann",
    items: [
      { title: "Report", body: "share this", included: true, chat: [{ q: "private", a: "private" }] },
      { title: "private", body: "hidden" },
    ],
    samples: ["private"],
  });
  const site = JSON.stringify(publicSnapshot(state));
  expect(site).toContain("share this");
  expect(site).not.toMatch(/hidden|private|samples|chat/);
  expect(workspaceSchema.safeParse({ ...state, paid: true }).success).toBe(false);
});
test("recommend checking output when judgment is weak, and map evidence to a real role", () => {
  expect(firstLesson([4, 3, 2, 2, 1])).toBe(2);
  const roles = learnerMatch(EXAMPLE_CAREER_MAP);
  expect(roles[0]?.title).toMatch(/Product Marketing Manager/);
  expect(roles[0]?.quote).toContain("launches");
  expect(roles).toHaveLength(4);
});

import { applySuggestion, deliveryObservation } from "../../apps/web/lib/workspace";
test("tutor edits preserve the draft and cannot add a suggestion twice", () => {
  expect(applySuggestion("Before", "After", "replace")).toBe("After");
  expect(applySuggestion("Before", "After", "append")).toBe("Before\n\nAfter");
  expect(applySuggestion("Before\n\nAfter", "After", "append")).toBeNull();
});
test("email receipts count only observed delivery states for the correct sending domain and message", () => {
  const msg = { id: "abc", last_event: "delivered", from: "Tutor <hello@myaiskilltutor.com>" };
  expect(deliveryObservation(msg, "abc")).toBe("delivered");
  expect(deliveryObservation({ ...msg, last_event: "sent" }, "abc")).toBeNull();
  expect(deliveryObservation({ ...msg, from: "X <hello@other.test>" }, "abc")).toBeNull();
  expect(deliveryObservation(msg, "different")).toBeNull();
});
