import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { salutationForHour, withSalutation } from "../../apps/web/components/dashboard-greeting";

// Live 2026-12-10: the dashboard said "Good evening" at 2:40 in the afternoon
// in Chicago, because the server chose the words by its own (UTC) clock.

describe("dashboard greeting", () => {
  test("the words follow the reader's hour", () => {
    expect(salutationForHour(5)).toBe("Good morning");
    expect(salutationForHour(11)).toBe("Good morning");
    expect(salutationForHour(12)).toBe("Good afternoon");
    expect(salutationForHour(14)).toBe("Good afternoon");
    expect(salutationForHour(17)).toBe("Good afternoon");
    expect(salutationForHour(18)).toBe("Good evening");
    expect(salutationForHour(2)).toBe("Good evening");
  });

  test("the server's time-of-day words are replaced, the name is kept", () => {
    expect(withSalutation("Good evening, Dana 👋", "Good afternoon")).toBe("Good afternoon, Dana 👋");
    expect(withSalutation("Good morning, there 👋", "Welcome back")).toBe("Welcome back, there 👋");
  });

  test("a greeting in another shape is left alone", () => {
    expect(withSalutation("Hello, Dana", "Good afternoon")).toBe("Hello, Dana");
  });

  test("the browser script and the component agree on the hours", () => {
    const runtime = readFileSync(path.resolve(process.cwd(), "apps/web/public/gemini-runtime.js"), "utf8");
    expect(runtime).toContain('if (hour >= 5 && hour < 12) return "Good morning";');
    expect(runtime).toContain('if (hour >= 12 && hour < 18) return "Good afternoon";');
  });

  test("the home page renders the greeting through the component", () => {
    const page = readFileSync(path.resolve(process.cwd(), "apps/web/app/dashboard/page.tsx"), "utf8");
    expect(page).toContain("<DashboardGreeting greeting={state.greeting} />");
  });
});
