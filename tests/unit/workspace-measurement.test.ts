import { describe, expect, test } from "vitest";
import { shouldPersistClientFunnelEvent } from "@/lib/funnel-events";
import { interactionSurface, safeControl, externalMetrics } from "@/lib/interactions";
import { submittedOnboarding, privateQuiz } from "@/lib/workspace-onboarding";
import { deliveryObservation, receiptPending } from "@/lib/workspace";

describe("submitted map context", () => {
  const quiz = { goal: "Grow in my role", focus: "Write handoffs", skipped: false, answers: [3,3,2,2,2] };
  const input = { role: "Store manager", years: "1–3 years", quiz };
  test("keeps the question and original choice with the recommended lesson", () => {
    const result = privateQuiz(submittedOnboarding.parse(input).quiz);
    expect(result.answers.map((row) => row.level)).toEqual(quiz.answers);
    expect(result.answers[3]).toMatchObject({ id: "ai_judgment", choice: "A little confident" });
    expect(result.startingLesson).toEqual("Checking AI Output");
    expect(result.focus).toEqual(quiz.focus);
  });
  test("records skips explicitly and rejects impossible or arbitrary extra fields", () => {
    for (const answers of [[0,1,1,1,1], [1,2,3], [1,2,3,4,6]]) {
      expect(submittedOnboarding.safeParse({ ...input, quiz: { ...quiz, answers } }).success).toBe(false);
    }
    expect(submittedOnboarding.safeParse({ ...input, privateKey: "x" }).success).toBe(false);
    const skipped = submittedOnboarding.parse({ ...input, quiz: { ...quiz, skipped: true, answers: [3] } });
    expect(privateQuiz(skipped.quiz)).toMatchObject({ skipped: true, startingLesson: "A project in your field" });
    expect(privateQuiz(skipped.quiz).answers).toHaveLength(1);
  });
});
describe("interaction analytics", () => {
  test("keeps the UI events, excludes private surfaces, authentication and payment", () => {
    for (const event of ["ui_clicked","ui_field_changed","workspace_question_viewed","workspace_experience_submitted"]) {
      expect(shouldPersistClientFunnelEvent(event)).toBe(true);
    }
    for (const path of ["/map/secret","/sign-in","/sign-up","/auth/callback","/dashboard/admin","/dashboard/billing","/portfolio/name"]) {
      expect(interactionSurface(path)).toBeNull();
    }
    expect(interactionSurface("/workspace")).toBe("workspace");
    expect(interactionSurface("/lp/landing")).toBe("lp");
    expect(safeControl("nav_tutor")).toBe("nav_tutor");
    expect(safeControl("Someone's title")).toBeUndefined();
  });
  test("external providers get QA and progress without typed values, quiz choices, IDs or links", () => {
    const data = { question: 3, traffic_type: "qa", step: "quiz", control: "quiz_option", level: 5, role_id: "private", answers: [3], text: "draft", page_url: "/map/secret", focus:"private" };
    for (const event of ["ui_clicked","ui_field_changed","workspace_answered"]) {
      expect(externalMetrics(event, data)).toEqual({ question: 3, traffic_type:"qa", step: "quiz", control: "quiz_option" });
    }
  });
  test("delivery and open observations can be followed by verified clicks", () => {
    expect(receiptPending([{event_type:"delivered"},{event_type:"opened"}])).toBe(true);
    expect(receiptPending([{event_type:"clicked"}])).toBe(false);
    expect(receiptPending([{event_type:"bounced"}])).toBe(false);
    expect(deliveryObservation({id:"m",from:"hello@myaiskilltutor.com",last_event:"clicked"}, "m")).toEqual("clicked");
  });
});
