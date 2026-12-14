import * as React from "react";
import { describe, expect, test, vi } from "vitest";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { LandingPage } from "@/components/landing/landing-page";
import { LANDING_META_DESCRIPTION } from "@/components/landing/landing-content";
import { selectDefaultProofToolTemplate } from "@/components/proof/proof-tool-templates";
import { SandboxStudio } from "@/components/proof/sandbox-studio";
import { renderSandboxTemplate } from "@/lib/proof/sandbox-templates";
import { normalizeSiteAccent } from "@/lib/proof/site-style";
import { BRAND_X_HANDLE, BRAND_X_URL } from "@/lib/site";

import { CAREER_PATHS, getCurriculumModuleById } from "@aitutor/shared";
import { CourseOverview, CourseModuleLesson } from "@/components/dashboard/route-course";
import { buildCourseView } from "@/lib/course-model";

vi.stubGlobal("React", React);
describe("career discovery", () => {
  const home = renderToStaticMarkup(React.createElement(LandingPage, { signedIn: false }));
  test("a short, readable search snippet describes the free result", () => {
    expect(LANDING_META_DESCRIPTION.length).toBeLessThanOrEqual(165);
    expect(LANDING_META_DESCRIPTION).toMatch(/four|4/i);
    expect(LANDING_META_DESCRIPTION).toMatch(/free/i);
  });
  test("the matching example and pricing are one click away without JavaScript", () => {
    expect(home).toMatch(/href="#example"/);
    expect(home).toMatch(/id="example"/);
    expect(home).toContain('href="/workspace"');
    expect(home).toContain('href="#film"');
    expect(home).toContain('id="film"');
  });
  test("the tour is opt-in, has captions and a poster and cannot autoplay", () => {
    const player = home.match(/<video[\s\S]*?<\/video>/)?.[0] ?? "";
    expect(player).toContain('preload="none"');
    expect(player).toContain("controls");
    expect(player).toContain('kind="captions"');
    expect(player).toContain('poster="/video/');
    expect(player).not.toMatch(/autoplay|the-missing-map/i);
  });
  test("the career example has an expandable guide and keyboard-accessible FAQs", () => {
    expect(home.match(/<summary\b/g)?.length ?? 0).toBeGreaterThan(4);
    expect(home).toMatch(/<a [^>]*href="#main"/);
  });
  test("share attribution links to the same identity as the X profile", () => {
    expect(new URL(BRAND_X_URL).pathname.slice(1).toLowerCase()).toBe(BRAND_X_HANDLE.slice(1).toLowerCase());
  });
});

describe("learner choices", () => {
  test.each([
    ["Scheduling Lead", "scheduling-workflow-optimizer"],
    ["Underwriting Specialist", "workflow-audit-checker"],
    ["Eligibility Coordinator", "workflow-audit-checker"],
    ["Fraud Investigator", "risk-review-auditor"],
    ["Case Manager", "workflow-audit-checker"],
  ])("suggests a relevant project for %s", (title, expected) => {
    expect(selectDefaultProofToolTemplate({ title })).toBe(expected);
  });
  test("a specific destination takes precedence over an old job", () => {
    expect(selectDefaultProofToolTemplate({ title: "Clinic Scheduling Lead", previousRole: "Fraud Investigator" })).toBe("scheduling-workflow-optimizer");
  });
  test("a first-time builder starts with a role-specific example, then keeps their own work", () => {
    const props = { initialApp: null, targetRole: "Compliance Analyst", publicPath: "/u/example", initialAiAvailable: false };
    const first = renderToStaticMarkup(React.createElement(SandboxStudio, props));
    expect(first).toContain(renderSandboxTemplate("case-review-audit").title);
    const initialApp = renderSandboxTemplate("roi-calculator", { title: "Quarterly cost comparison" });
    const returning = renderToStaticMarkup(React.createElement(SandboxStudio, { ...props, initialApp }));
    expect(returning).toContain("Quarterly cost comparison");
  });
  test("a new page adopts the blue palette and a learner's explicit choice survives", () => {
    expect(normalizeSiteAccent(undefined)).toBe("blue");
    expect(normalizeSiteAccent("green")).toBe("green");
  });
});

describe("course navigation", () => {
  test("each level has a jump link, real progress and a visible next lesson", () => {
    const course = buildCourseView("marketing-seo", {
      completedTutorTitles: [], startedModuleIds: [], proof: { site: false, model: false, log: false }, lab: null,
    });
    const html = renderToStaticMarkup(React.createElement(CourseOverview, { course, trackOptions: CAREER_PATHS.map(({ id, name }) => ({ id, name })), suggestion: null }));
    for (const level of course.levels) {
      expect(html).toContain(`href="#course-level-${level.id}"`);
      expect(html).toContain(`id="course-level-${level.id}"`);
    }
    expect(html).toContain(`max="${course.totalCount}"`);
    expect(html).toContain(`href="${course.nextModule!.href}"`);
  });

  test("a lesson links to its example and project steps before the full text", () => {
    const { module } = getCurriculumModuleById("mkt-content-briefs-voice")!;
    const html = renderToStaticMarkup(React.createElement(CourseModuleLesson, { module, levelLabel: "Level 2", status: "started", trackNote: null, nextHref: null }));
    for (const id of ["course-example", "course-playbook"]) {
      expect(html).toContain(`href="#${id}"`);
      expect(html.indexOf(`href="#${id}"`)).toBeLessThan(html.indexOf('id="course-lesson"'));
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).toContain("Continue in your workbench");
    expect(html).toContain('data-testid="course-module-ask-tutor"');
  });
});
