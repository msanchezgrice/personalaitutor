import { readFileSync } from "node:fs";
import path from "node:path";
import * as React from "react";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { describe, expect, test, vi } from "vitest";

import { LandingPage } from "@/components/landing/landing-page";

vi.stubGlobal("React", React);

function read(relativePath: string) {
  return readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

describe("anonymous assessment routing", () => {
  test("landing CTAs lead to the free career map, not to a sign-up gate", () => {
    const source = read("apps/web/app/page.tsx");
    const landing = read("apps/web/components/landing/landing-page.tsx");
    const hero = read("apps/web/components/landing/hero-form.tsx");

    expect(source).not.toContain("/sign-up?redirect_url=/onboarding/");
    expect(landing).not.toContain("/sign-up?redirect_url=/onboarding/");
    expect(landing).toContain('href="/workspace?step=new"');
    expect(hero).toContain('"/workspace?from=home"');
    expect(hero).toContain('"/map?upload=1"');
  });

  test("signed-in visitors keep the dashboard shortcut in the landing header", () => {
    const html = renderToStaticMarkup(React.createElement(LandingPage, { signedIn: true, remappedRoutes: [], guides: [] }));
    expect(html).toContain('href="/dashboard/?welcome=1"');
    expect(html).not.toContain("Log in");

    const signedOut = renderToStaticMarkup(React.createElement(LandingPage, { signedIn: false, remappedRoutes: [], guides: [] }));
    expect(signedOut).not.toContain('href="/dashboard/?welcome=1"');
    expect(signedOut).toContain("Log in");
  });

  test("landing CTA click tracking follows the career map links", () => {
    const source = read("apps/web/components/home-page-tracking.tsx");

    expect(source).toContain("a[href^='/map']");
    expect(source).toContain("[data-testid^='cta-']");
    expect(source).toContain('"landing_cta_clicked"');
    expect(source).toContain('"landing_page_viewed"');
  });

  test("the shared Gemini template renderer no longer rewrites assessment links to sign-up", () => {
    const source = read("apps/web/components/gemini-static-page.tsx");

    expect(source).not.toContain("'href=\"/assessment/\"': 'href=\"/sign-up");
    expect(source).not.toContain("'href=\"/assessment\"': 'href=\"/sign-up");
    expect(source).not.toContain("/sign-up?redirect_url=/onboarding/");
  });

  test("the assessment stays reachable from the landing page footer", () => {
    const html = renderToStaticMarkup(React.createElement(LandingPage, { signedIn: false, remappedRoutes: [], guides: [] }));
    expect(html).toContain('href="/assessment"');
  });

  test("/assessment hosts the anonymous flow instead of redirecting to onboarding", () => {
    const source = read("apps/web/app/assessment/page.tsx");

    expect(source).not.toContain('redirect("/onboarding")');
    expect(source).toContain("AnonymousAssessment");
  });

  test("anonymous flow captures the new funnel events without an onboarding session id", () => {
    const source = read("apps/web/components/anonymous-assessment.tsx");

    expect(source).toContain('"anonymous_assessment_started"');
    expect(source).toContain('"anonymous_assessment_completed"');
    expect(source).toContain('"assessment_email_captured"');
    expect(source).toContain("anonymous_assessment_id");
    // The persisted funnel pipeline maps `session_id` to onboarding sessions;
    // anonymous assessments must never masquerade as one.
    expect(source).not.toContain("session_id:");
    // Email is captured at the end, to deliver the report.
    expect(source).toContain("email");
  });

  test("anonymous flow never gates on Clerk before the quiz", () => {
    const source = read("apps/web/components/anonymous-assessment.tsx");

    expect(source).not.toContain("SignUpButton");
    expect(source).not.toContain("useAuth");
    expect(source).not.toContain("Create your account first");
  });

  test("report page renders the score and tracks the view", () => {
    const page = read("apps/web/app/assessment/report/[token]/page.tsx");
    expect(page).toContain("readinessScore");
    expect(page).toContain("AssessmentReportTracking");

    const tracking = read("apps/web/components/assessment-report-tracking.tsx");
    expect(tracking).toContain('"assessment_report_viewed"');
    expect(tracking).toContain("anonymous_assessment_id");
  });

  test("anonymous assessment API routes exist and fail loudly on report generation", () => {
    const start = read("apps/web/app/api/assessment/anonymous/start/route.ts");
    expect(start).toContain("createAnonymousAssessment");

    const submit = read("apps/web/app/api/assessment/anonymous/submit/route.ts");
    expect(submit).toContain("generateAssessmentReport");
    expect(submit).toContain("appendAssessmentReport");
    expect(submit).toContain("ASSESSMENT_REPORT_FAILED");
    // Hard failure contract: no rule-based fallback text on LLM failure.
    expect(submit).not.toContain("assessmentTemplates");

    const email = read("apps/web/app/api/assessment/anonymous/email/route.ts");
    expect(email).toContain("captureAssessmentEmail");
    expect(email).toContain("sendAssessmentReportEmail");
  });

  test("anonymous assessments are linked to profiles where claiming already happens", () => {
    const dashboardLib = read("apps/web/app/dashboard/_lib.ts");
    expect(dashboardLib).toContain("linkAnonymousAssessmentsToProfile");

    const claimRoute = read("apps/web/app/api/onboarding/claim/route.ts");
    expect(claimRoute).toContain("linkAnonymousAssessmentsToProfile");

    const completeRoute = read("apps/web/app/api/onboarding/complete/route.ts");
    expect(completeRoute).toContain("linkAnonymousAssessmentsToProfile");
  });

  test("/learn hub, article pages, header, and footer route to free /map and /assessment instead of /sign-up gate", () => {
    const learnFiles = [
      "apps/web/components/learning-header.tsx",
      "apps/web/components/learning-footer.tsx",
      "apps/web/app/learn/page.tsx",
      "apps/web/app/learn/[slug]/page.tsx",
    ];
    for (const file of learnFiles) {
      const source = read(file);
      expect(source, file).not.toContain("/sign-up?redirect_url=/onboarding/");
    }

    // The learn header reuses the site header, whose nav and primary action
    // go to /remapped and the free /map.
    const header = read("apps/web/components/learning-header.tsx");
    expect(header).toContain("<RemapSiteHeader");
    const siteChrome = read("apps/web/components/remap/site-chrome.tsx");
    expect(siteChrome).toContain('href: "/map"');
    expect(siteChrome).toContain('href: "/remapped"');

    const footer = read("apps/web/components/learning-footer.tsx");
    expect(footer).toContain('href="/map"');
    expect(footer).toContain('href="/assessment"');
    expect(footer).toContain('href="/remapped"');

    const learnHub = read("apps/web/app/learn/page.tsx");
    expect(learnHub).toContain("LearnPageTracking");
    expect(learnHub).toContain('href="/map"');
    expect(learnHub).toContain('href="/assessment"');

    const learnArticle = read("apps/web/app/learn/[slug]/page.tsx");
    expect(learnArticle).toContain("LearnPageTracking");
    expect(learnArticle).toContain('href="/map"');
    expect(learnArticle).toContain('href="/assessment"');
    expect(learnArticle).toContain('href="/remapped"');
  });
});
