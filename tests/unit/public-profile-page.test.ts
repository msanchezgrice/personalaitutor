import { beforeEach, describe, expect, test, vi } from "vitest";
import React, { createElement } from "react";
// eslint-disable-next-line import/no-relative-packages -- matches existing test convention
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import {
  createProject,
  recordProjectArtifact,
  resetStateForTests,
  upsertBillingSubscription,
  upsertUserProfile,
} from "@aitutor/shared";
import {
  appendAssessmentReport,
  resetAnonymousAssessmentStateForTests,
} from "@/lib/anonymous-assessment";
import { resetTutorSessionStateForTests } from "@/lib/tutor-session";
import { resetDailyActionStateForTests } from "@/lib/daily-action";
import type { AssessmentReport } from "@/lib/assessment-report";
import { runtimePublishProfile } from "@/lib/runtime";

/**
 * End-to-end (in code) coverage for the public proof page: memory-mode real
 * stores feed the page component, so what renders here is exactly what the
 * publish flow produces — no mocked read models.
 */

const authSeedMock = vi.hoisted(() => vi.fn(async () => null as { userId: string } | null));
vi.mock("@/lib/auth", () => ({ getAuthSeed: authSeedMock }));
// The voice model, Model Lab and build log sections are async server
// components owned by other workstreams; stub them so the sync renderer works.
vi.stubGlobal("React", React);
vi.mock("@/components/proof/profile-voice-model-section", () => ({
  ProfileVoiceModelSection: () => createElement("section", { "data-stub": "voice-model" }),
}));
vi.mock("@/components/proof/profile-model-lab-section", () => ({
  ProfileModelLabSection: () => createElement("section", { "data-stub": "model-lab" }),
}));
vi.mock("@/components/proof/profile-build-log-section", () => ({
  ProfileBuildLogSection: () => createElement("section", { "data-stub": "build-log" }),
}));

import PublicProfilePage from "@/app/u/[handle]/page";
import PublicProjectPage from "@/app/u/[handle]/projects/[projectSlug]/page";

function makeReport(score: number): AssessmentReport {
  return {
    readinessScore: score,
    headline: `Readiness headline ${score}`,
    summary: "Summary.",
    strengths: [{ title: "Prompting", detail: "Fast iterations." }],
    gaps: [{ title: "Automation", whyItMatters: "Time.", marketImpact: "high" }],
    recommendedPath: { careerPathId: "product-management", reason: "Fit." },
    thirtyDayPlan: [
      { week: 1, focus: "Interview synthesis", actions: ["Do it"], moduleTitle: "Synthetic User Research" },
      { week: 2, focus: "Wireframe sprint", actions: ["Do it"], moduleTitle: "AI Wireframing" },
    ],
  };
}

async function renderProfile(handle: string) {
  const element = await PublicProfilePage({ params: Promise.resolve({ handle }) });
  return renderToStaticMarkup(element);
}

async function seedPublishedUser() {
  const profile = upsertUserProfile({
    id: "user-page-1",
    handle: "page-builder",
    name: "Page Builder",
    headline: "Product Manager",
    bio: "Building AI proof in public.",
    careerPathId: "product-management",
    published: true,
    skills: [{ skill: "PRD Generation", status: "built", score: 0.73, evidenceCount: 2 }],
    tools: ["Cursor"],
    socialLinks: {},
  });
  return profile;
}

describe("public profile page (memory mode, real data assembly)", () => {
  beforeEach(() => {
    resetStateForTests();
    resetAnonymousAssessmentStateForTests();
    resetTutorSessionStateForTests();
    resetDailyActionStateForTests();
    authSeedMock.mockResolvedValue(null);
  });

  test("published profile renders score, plan, gated skills, and real artifact links from real tables", async () => {
    const profile = await seedPublishedUser();
    const project = createProject({
      userId: profile.id,
      title: "Discovery Copilot",
      description: "Interview synthesis workflow.",
    });
    if (!project) throw new Error("TEST_PROJECT_CREATE_FAILED");
    recordProjectArtifact({
      projectId: project.id,
      userId: profile.id,
      kind: "pdf",
      url: `/generated/${project.slug}/pdf-1.pdf`,
      logMessage: "Generated brief",
      metadata: { source: "generated_artifact", contentId: "content-page-1" },
    });
    await appendAssessmentReport({
      anonymousAssessmentId: "assessment-page-1",
      learnerProfileId: profile.id,
      readinessScore: 54,
      report: makeReport(54),
    });
    await appendAssessmentReport({
      anonymousAssessmentId: "assessment-page-1",
      learnerProfileId: profile.id,
      readinessScore: 61,
      report: makeReport(61),
    });

    const html = await renderProfile(profile.handle);

    // The same page every learner gets, built from real tables.
    expect(html).toContain('data-testid="proof-site-page"');
    expect(html).toContain('data-variant="public"');

    // The latest assessment score is one plain fact, never a headline number.
    expect(html).toContain("AI skills assessment");
    expect(html).toContain("61 of 100");
    expect(html).not.toContain("AI-readiness score");
    expect(html).not.toContain("since first assessment");

    // No plan, XP, levels, momentum or tooling box on the public page.
    expect(html).not.toContain("30-Day Plan");
    expect(html).not.toContain("Momentum");
    expect(html).not.toContain("Tooling and signals");
    expect(html).not.toMatch(/\bXP\b/);

    // Gated skills: built evidence exists, no completed tutor session =>
    // "Built", never "Checked", and never the old percentage bars
    // (skill score 0.73 would have rendered as "73%").
    expect(html).toContain("PRD Generation");
    expect(html).toContain(">Built<");
    expect(html).not.toContain("Checked in a tutor session");
    expect(html).not.toContain("73%");

    // Real built work a stranger can open, with its artifact link.
    expect(html).toContain("Things I built");
    expect(html).toContain("Discovery Copilot");
    expect(html).toContain(`/generated/${project.slug}/pdf-1.pdf`);
    expect(html).toContain(`href="/u/${profile.handle}/projects/${project.slug}"`);

    // Tools as one plain line.
    expect(html).toContain("Tools I use:</span> Cursor.");
  });

  test("placeholder-era artifacts never render: excluded from links, counts, and skill gating", async () => {
    const profile = await seedPublishedUser();
    const project = createProject({
      userId: profile.id,
      title: "Legacy Project",
      description: "Has only a placeholder artifact.",
    });
    if (!project) throw new Error("TEST_PROJECT_CREATE_FAILED");
    // Simulate the legacy pipeline: artifact URL recorded with NO content id.
    recordProjectArtifact({
      projectId: project.id,
      userId: profile.id,
      kind: "website",
      url: `/generated/${project.slug}/website-1.html`,
      logMessage: "Legacy placeholder artifact",
      metadata: {},
    });

    const html = await renderProfile(profile.handle);

    expect(html).not.toContain(`/generated/${project.slug}/website-1.html`);
    // Nothing to open, so it is not portfolio: one plain "working on next" line.
    expect(html).not.toContain("Things I built");
    expect(html).toContain("Working on next:</span> Legacy Project.");
    // Never a zero shown as a stat.
    expect(html).not.toContain("0 proof artifacts");
    expect(html).not.toContain("No verified skills yet");
  });

  test("a published user with no report, plan, streak, or sessions renders gracefully with sections hidden", async () => {
    const profile = upsertUserProfile({
      id: "user-bare-page",
      handle: "bare-page-user",
      name: "Bare Page User",
      published: true,
      skills: [],
    });

    const html = await renderProfile(profile.handle);

    // Name and the footer: still a complete page, with every empty section left out.
    // No chosen title and no map: no title line (never the onboarding headline).
    expect(html).toContain(">Bare Page User</h1>");
    expect(html).not.toContain('data-testid="proof-site-title"');
    expect(html).not.toContain('data-testid="proof-site-checking"');
    expect(html).not.toContain('data-testid="proof-site-facts"');
    expect(html).not.toContain('data-testid="proof-site-skills"');
    expect(html).not.toContain("Things I built");
    expect(html).not.toContain("AI skills assessment");
    expect(html).not.toContain("Current streak");
    expect(html).not.toContain("Level 1");
    expect(html).not.toContain(">0<");
  });

  test("unpublished profiles 404 for anonymous visitors but render as owner preview for the owner", async () => {
    const profile = upsertUserProfile({
      id: "user-private-page",
      handle: "private-page-user",
      name: "Private Page User",
      published: false,
      skills: [],
    });

    await expect(renderProfile(profile.handle)).rejects.toThrow();

    authSeedMock.mockResolvedValue({ userId: profile.id });
    const html = await renderProfile(profile.handle);
    expect(html).toContain('data-variant="preview"');
    expect(html).toContain("Private preview. Only you can see this page until you publish it.");
    // The owner gets their way back to the dashboard.
    expect(html).toContain('href="/dashboard/profile"');
  });

  test("visitors get the career map, not a Dashboard button that sends them to sign-in", async () => {
    const profile = await seedPublishedUser();
    const html = await renderProfile(profile.handle);
    expect(html).toContain('data-testid="cta-map-career-profile"');
    expect(html).not.toContain('href="/dashboard/profile"');

    const example = await renderProfile("alex-chen-ai");
    expect(example).toContain("Map your own career");
    expect(example).not.toContain(">Dashboard<");

    const project = renderToStaticMarkup(
      await PublicProjectPage({ params: Promise.resolve({ handle: "alex-chen-ai", projectSlug: "customer-support-copilot" }) }),
    );
    expect(project).toContain('data-testid="cta-map-career-project"');
    expect(project).not.toContain('href="/dashboard/projects"');
  });

  test("publish flow: runtimePublishProfile flips the flag and the page serves the public label", async () => {
    const profile = upsertUserProfile({
      id: "user-publish-flow",
      handle: "publish-flow-user",
      name: "Publish Flow User",
      published: false,
      skills: [],
    });

    // Before publish: anonymous visitors get a 404.
    await expect(renderProfile(profile.handle)).rejects.toThrow();

    // Publish requires billing entitlement (same gate as /api/profile/publish).
    upsertBillingSubscription({
      userId: profile.id,
      stripeCustomerId: "cus_test",
      stripeSubscriptionId: "sub_test",
      stripePriceId: "price_test",
      status: "active",
      trialEndsAt: null,
      currentPeriodEndsAt: null,
      cancelAtPeriodEnd: false,
    });
    const published = await runtimePublishProfile(profile.id);
    expect(published?.published).toBe(true);

    const html = await renderProfile(profile.handle);
    expect(html).toContain('data-variant="public"');
    expect(html).not.toContain("Private preview");
  });

  test("the example profile keeps its label and demonstrates the rebuilt sections", async () => {
    const html = await renderProfile("alex-chen-ai");

    expect(html).toContain("Example profile");
    expect(html).toContain('data-variant="example"');
    expect(html).toContain("78 of 100");
    expect(html).toContain("Checked in a tutor session");
    expect(html).toContain("/generated/demo/");
    expect(html).not.toContain("Momentum");
    expect(html).not.toContain("Current streak");
    // The old fabricated skill-percentage badges (86%/79%-style) are gone;
    // the example's 0.82-score skill must not render as "82%".
    expect(html).not.toContain("82%");
  });

  test("the example project page renders only content-backed outputs", async () => {
    const element = await PublicProjectPage({
      params: Promise.resolve({ handle: "alex-chen-ai", projectSlug: "customer-support-copilot" }),
    });
    const html = renderToStaticMarkup(element);
    expect(html).toContain("/generated/demo/pdf-support-brief.pdf");
    expect(html).toContain("Project brief (PDF)");
    expect(html).toContain("Proof artifacts");
    expect(html).toContain('data-testid="example-project-label"');
  });

  test("every project card on the example profile opens a page", async () => {
    const element = await PublicProjectPage({
      params: Promise.resolve({ handle: "alex-chen-ai", projectSlug: "lead-scraper-pro" }),
    });
    const html = renderToStaticMarkup(element);
    expect(html).toContain("Lead Scraper Pro");
    expect(html).toContain("/generated/demo/pptx-lead-scraper.pptx");
    expect(html).toContain("Example project");
    await expect(
      PublicProjectPage({ params: Promise.resolve({ handle: "alex-chen-ai", projectSlug: "not-a-project" }) }),
    ).rejects.toThrow();
  });

  test("the fictional example has no social links", async () => {
    const html = await renderProfile("alex-chen-ai");
    expect(html).not.toContain("linkedin.com/in/");
    expect(html).toContain("fictional person");
  });
});
