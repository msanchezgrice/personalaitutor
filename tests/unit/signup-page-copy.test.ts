import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const signUpPagePath = path.resolve(process.cwd(), "apps/web/app/sign-up/[[...sign-up]]/page.tsx");

/**
 * UX audit F3 (2026-07-07): the sign-up side panel claimed the report is
 * gated behind an account ("Create your account first so we can save your
 * answers... email your results") — false since Phase 1 made the assessment
 * anonymous and already emailed the report. The panel now sells what an
 * account actually adds: saving the score and raising it.
 */
describe("sign-up page copy (F3)", () => {
  const source = readFileSync(signUpPagePath, "utf8");

  test("legacy account-gated assessment copy is gone", () => {
    expect(source).not.toContain("Create your account first so we can save your answers");
    expect(source).not.toContain("Get your AI assessment report by email");
    expect(source).not.toContain("sent to your inbox when complete");
  });

  test("panel sells raising the score, not unlocking the report", () => {
    expect(source).toContain("Your score is saved");
    expect(source).toMatch(/rais(e|ing)/i);
    expect(source).toMatch(/tutor session/i);
  });

  test("default panel does not claim the free Career Map needs an account", () => {
    // The map is free with no account (/pricing says so); an account saves it and unlocks the paid tools.
    expect(source).not.toContain("Create your account to see which AI roles fit");
    expect(source).toContain("free and needs no account");
    expect(source).toMatch(/save your map/i);
    expect(source).toMatch(/practice briefs privately/i);
    // The ?from=map panel is untouched.
    expect(source).toContain("<SignUpMapPanel />");
  });
});

test("account creation leads with the form and keeps the selected offer visible on phones", () => {
  const signUp = readFileSync(signUpPagePath, "utf8");
  const signIn = readFileSync(path.resolve(process.cwd(), "apps/web/app/sign-in/[[...sign-in]]/page.tsx"), "utf8");
  for (const page of [signUp, signIn]) {
    expect(page).toContain("auth-studio.module.css");
    expect(page).toContain('colorPrimary: "#2245e8"');
    expect(page).toContain("AuthWidgetFallback");
    expect(page).toContain("forceRedirectUrl={forceRedirectUrl}");
  }
  expect(signUp).toContain("styles.intro");
  expect(signUp).toContain("styles.widget");
  expect(signUp).toContain("SignUpPricingPanel plan={planValue}");
});

test("the product overview has only live destinations and no legacy runtime", () => {
  const page = readFileSync(path.resolve(process.cwd(), "apps/web/app/architecture/page.tsx"), "utf8");
  expect(page).not.toContain("GeminiStaticPage");
  expect(page).toContain("RemapSiteHeader");
  expect(page).toContain("index: false");
  for (const path of ["/map", "/roles", "/gallery", "/verify"]) expect(page).toContain(`"${path}"`);
});
