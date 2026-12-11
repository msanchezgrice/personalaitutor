import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { lifecycleFromAddress, sendResendEmail } from "../../apps/worker/src/resend-email";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("worker email sender", () => {
  it("refuses to send without RESEND_FROM_EMAIL and names the missing variable", async () => {
    vi.stubEnv("RESEND_API_KEY", "fake-local-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendResendEmail({ to: "fixture@example.invalid", subject: "s", html: "h", text: "t" });
    expect(result).toMatchObject({ ok: false, errorCode: "RESEND_FROM_EMAIL_MISSING" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(lifecycleFromAddress()).toBeNull();
  });

  it("sends from the configured sender, never the shared test sender", async () => {
    vi.stubEnv("RESEND_API_KEY", "fake-local-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "My AI Skill Tutor <hello@brand.test>");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "m1" }) });
    vi.stubGlobal("fetch", fetchMock);

    await sendResendEmail({ to: "fixture@example.invalid", subject: "s", html: "h", text: "t" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).from).toBe("My AI Skill Tutor <hello@brand.test>");
  });

  it("no sender anywhere in the worker or web email code falls back to Resend's test address", () => {
    for (const rel of [
      "apps/worker/src/resend-email.ts",
      "apps/web/lib/campaign-email.ts",
      "apps/web/lib/career-map/email.ts",
    ]) {
      const src = readFileSync(path.resolve(process.cwd(), rel), "utf8");
      expect(src, rel).not.toContain("onboarding@resend.dev");
      expect(src, rel).toContain("resolveResendSender");
    }
  });

  it("the worker builds reminders from the stored plan and logs a missing sender by name", () => {
    const worker = readFileSync(path.resolve(process.cwd(), "apps/worker/src/index.ts"), "utf8");
    expect(worker).toContain("decideBillingCheckoutReminderSend");
    expect(worker).toContain("RESEND_FROM_EMAIL_MISSING_MESSAGE");
  });
});
