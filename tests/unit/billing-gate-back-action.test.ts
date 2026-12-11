import { describe, expect, test } from "vitest";
import { billingGateBackAction } from "@/lib/billing";

/** The gate's secondary button must lead somewhere real: Career Map visitors never had an onboarding report. */
describe("billing gate back action", () => {
  test("an onboarding session keeps Back to My Report", () => {
    expect(billingGateBackAction({ onboardingSessionId: "sess_1", careerMapToken: "tok_abcdefgh" })).toEqual({
      href: "/onboarding?view=report&sessionId=sess_1",
      label: "Back to My Report",
    });
  });

  test("a learner with a linked Career Map goes back to it", () => {
    expect(billingGateBackAction({ onboardingSessionId: null, careerMapToken: "tok abc/1" })).toEqual({
      href: "/map/tok%20abc%2F1",
      label: "Back to my Career Map",
    });
  });

  test("anyone else is offered the free map instead of an empty report", () => {
    expect(billingGateBackAction({})).toEqual({ href: "/map", label: "Draw my free Career Map" });
    expect(billingGateBackAction({ onboardingSessionId: "  ", careerMapToken: "" })).toEqual({ href: "/map", label: "Draw my free Career Map" });
  });
});
