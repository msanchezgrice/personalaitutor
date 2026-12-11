import { describe, expect, test, vi } from "vitest";
import {
  buildModelLabCapAlertEmail,
  modelLabNearCapThreshold,
  sendModelLabCapAlert,
  shouldSendModelLabCapAlert,
} from "@/lib/model-lab/cap-alert";

describe("Model Lab global cap alert", () => {
  test("warns at 80% of the cap", () => {
    expect(modelLabNearCapThreshold(30)).toBe(24);
    expect(modelLabNearCapThreshold(1)).toBe(1);
  });

  test("holds back repeats of the same kind for 6 hours", () => {
    const sent = new Map();
    const t0 = 1_000_000;
    expect(shouldSendModelLabCapAlert("hit", t0, sent)).toBe(true);
    expect(shouldSendModelLabCapAlert("hit", t0 + 60_000, sent)).toBe(false);
    expect(shouldSendModelLabCapAlert("near", t0 + 60_000, sent)).toBe(true);
    expect(shouldSendModelLabCapAlert("hit", t0 + 6 * 60 * 60 * 1000, sent)).toBe(true);
  });

  test("the email says what happened and how to raise the cap", () => {
    const hit = buildModelLabCapAlertEmail({ kind: "hit", total: 30, cap: 30 });
    expect(hit.subject).toContain("hit its training cap (30 of 30 runs)");
    expect(hit.text).toContain("A learner was just turned away");
    expect(hit.text).toContain("MODEL_LAB_GLOBAL_RUNS_PER_MONTH");
    expect(buildModelLabCapAlertEmail({ kind: "near", total: 24, cap: 30 }).subject).toContain("near its training cap");
  });

  test("emails the first admin address through Resend and logs an error line", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("ADMIN_EMAIL_ALLOWLIST", "owner@example.com");
    vi.stubEnv("RESEND_FROM_EMAIL", "My AI Skill Tutor <hello@brand.test>");
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await sendModelLabCapAlert({ kind: "hit", total: 30, cap: 30, nowMs: 42, fetchImpl: fetchImpl as unknown as typeof fetch });
    const resendCall = fetchImpl.mock.calls.find((call) => String((call as unknown[])[0]).includes("api.resend.com"));
    expect(resendCall).toBeTruthy();
    expect(JSON.parse(String(((resendCall as unknown[])[1] as RequestInit).body)).to).toEqual(["owner@example.com"]);
    expect(errors.mock.calls.some((args) => String(args[0]).startsWith("[model-lab-cap] hit"))).toBe(true);
    errors.mockRestore();
    vi.unstubAllEnvs();
  });

  test("no RESEND_FROM_EMAIL: no Resend call, a named error, no fallback to the test sender", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("ADMIN_EMAIL_ALLOWLIST", "owner@example.com");
    vi.stubEnv("RESEND_FROM_EMAIL", "");
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await sendModelLabCapAlert({ kind: "near", total: 24, cap: 30, nowMs: 43, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(fetchImpl.mock.calls.some((call) => String((call as unknown[])[0]).includes("api.resend.com"))).toBe(false);
    expect(errors.mock.calls.some((args) => String(args[0]).includes("RESEND_FROM_EMAIL_MISSING"))).toBe(true);
    errors.mockRestore();
    vi.unstubAllEnvs();
  });
});
