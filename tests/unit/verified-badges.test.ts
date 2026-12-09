import React, { createElement } from "react";
import fs from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  createProject,
  markSkillVerified,
  recordProjectArtifact,
  resetStateForTests,
  upsertUserProfile,
} from "@aitutor/shared";
import {
  completeTutorSession,
  completeTutorSessionStep,
  resetTutorSessionStateForTests,
  setTutorChecklistItem,
  startTutorSession,
} from "@/lib/tutor-session";
import {
  buildBadgeSvgPath,
  buildBadgeVerifyPath,
  buildLearnerBadgeId,
  buildLinkedInAddToProfileUrl,
  parseLearnerBadgeId,
  slugifySkillName,
} from "@/lib/badges/types";
import {
  computeBadgeVerificationCode,
  verifyBadgeVerificationCode,
} from "@/lib/badges/verification-code";
import {
  DEMO_PRIMARY_BADGE_ID,
  getDemoBadgeById,
  getDemoBadges,
} from "@/lib/badges/demo-badges";
import {
  listVerifiedBadgesByHandle,
  resolveVerifiedBadge,
} from "@/lib/badges/resolve-badge";
import { renderVerifiedBadgeSvg } from "@/lib/badges/render-badge-svg";
import { GET as getBadgeJson } from "@/app/api/badges/[badgeId]/route";
import { GET as getBadgeSvg } from "@/app/api/badges/[badgeId]/svg/route";
import { VerifiedBadgeCard } from "@/components/badges/verified-badge-card";
import { VerifiedBadgesStrip } from "@/components/badges/verified-badges-strip";
import VerifyBadgePage, {
  generateMetadata,
} from "@/app/verify/[badgeId]/page";

vi.stubGlobal("React", React);

async function seedRealVerifiedLearner(options: {
  handle: string;
  published: boolean;
  completeSession: boolean;
  addRealArtifact: boolean;
}) {
  const userId = `user-${options.handle}`;
  upsertUserProfile({
    id: userId,
    handle: options.handle,
    name: "Taylor Brooks",
    headline: "Operations Analyst",
    bio: "Building verifiable AI workflow automation for operations teams.",
    careerPathId: "operations",
    published: options.published,
  });

  const project = createProject({
    userId,
    title: "Operations Triage Workbench",
    description: "Automated triage rules and escalation routing.",
    state: "built",
  });

  markSkillVerified({
    userId,
    projectId: project.id,
    skill: "AI Workflow Operations",
  });

  if (options.addRealArtifact) {
    recordProjectArtifact({
      projectId: project.id,
      userId,
      kind: "website",
      url: "/generated/ops/triage-workbench.html",
      logMessage: "Published Ops Triage Workbench artifact",
      metadata: {
        source: "generated_artifact",
        contentId: "content-real-001",
        label: "Ops Triage Workbench",
      },
    });
  }

  if (options.completeSession) {
    const session = await startTutorSession({
      projectId: project.id,
      learnerProfileId: userId,
      guide: {
        careerPathId: "operations",
        moduleTitle: "AI Operations Triage & Escalation",
        steps: ["Map escalation rules"],
        stepDefinitions: [
          {
            title: "Map escalation rules",
            whyThisStep: "Prevent missed high-risk tickets.",
          },
        ],
        proofChecklist: ["Publish live triage workbench"],
      } as unknown as Parameters<typeof startTutorSession>[0]["guide"],
    });

    await completeTutorSessionStep({
      sessionId: session.id,
      learnerProfileId: userId,
      stepIndex: 0,
      evidenceNote: "Documented severity thresholds.",
    });
    await setTutorChecklistItem({
      sessionId: session.id,
      learnerProfileId: userId,
      itemIndex: 0,
      done: true,
      evidence: "Published triage workbench artifact.",
    });
    const completed = await completeTutorSession({
      sessionId: session.id,
      learnerProfileId: userId,
    });
    expect(completed.ok).toBe(true);
  }

  return { userId, project };
}

beforeEach(() => {
  resetStateForTests();
  resetTutorSessionStateForTests();
});

describe("badge IDs, slugs, and immutable verification codes", () => {
  test("slugifies skill names and round-trips {handle}--{skillSlug} IDs", () => {
    expect(slugifySkillName("AI Workflow Operations & QA")).toBe(
      "ai-workflow-operations-qa",
    );
    const id = buildLearnerBadgeId("taylor-brooks", "AI Workflow Operations");
    expect(id).toBe("taylor-brooks--ai-workflow-operations");
    expect(parseLearnerBadgeId(id)).toEqual({
      handle: "taylor-brooks",
      skillSlug: "ai-workflow-operations",
    });
  });

  test("rejects malformed or unsafe badge IDs", () => {
    expect(parseLearnerBadgeId("../etc/passwd")).toBeNull();
    expect(parseLearnerBadgeId("no-separator-here")).toBeNull();
    expect(parseLearnerBadgeId("bad--slug--extra")).toBeNull();
    expect(parseLearnerBadgeId("UPPER!CASE--skill")).toBeNull();
  });

  test("computes immutable HMAC verification codes independent of mutable timestamps", () => {
    const baseInput = {
      subjectId: "user-123",
      learnerHandle: "taylor-brooks",
      skillSlug: "ai-workflow-operations",
      issuedAt: "2026-12-08T15:00:00.000Z",
    };
    const laterInput = {
      ...baseInput,
      issuedAt: "2027-06-15T12:00:00.000Z",
    };
    const codeA = computeBadgeVerificationCode(baseInput);
    const codeB = computeBadgeVerificationCode(laterInput);
    expect(codeA).toBe(codeB);
    expect(codeA).toMatch(/^MAST-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
    expect(verifyBadgeVerificationCode(baseInput, codeA)).toBe(true);
    expect(verifyBadgeVerificationCode(baseInput, "MAST-0000-0000-0000")).toBe(
      false,
    );
  });

  test("every demo badge carries a valid deterministic sample HMAC verification code", () => {
    const demos = getDemoBadges();
    expect(demos.length).toBeGreaterThanOrEqual(1);
    for (const demo of demos) {
      expect(demo.verificationCode).toMatch(
        /^MAST-SAMPLE-[0-9A-F]{4}-[0-9A-F]{4}$/,
      );
      expect(
        verifyBadgeVerificationCode(
          {
            subjectId: demo.badgeId,
            learnerHandle: demo.learnerHandle,
            skillSlug: demo.skillSlug,
            isDemo: true,
          },
          demo.verificationCode,
        ),
      ).toBe(true);
    }
  });
});

describe("LinkedIn Add to Profile certification URL builder", () => {
  test("produces a pre-filled LinkedIn certification URL with issuer, date, certUrl, and certId", () => {
    const demo = getDemoBadgeById(DEMO_PRIMARY_BADGE_ID)!;
    const rawUrl = buildLinkedInAddToProfileUrl(
      {
        ...demo,
        badgeId: "taylor-brooks--ai-workflow-operations",
        verificationCode: "MAST-ABCD-1234-EF56",
      },
      "https://www.myaiskilltutor.com",
    );
    const parsed = new URL(rawUrl);

    expect(parsed.origin + parsed.pathname).toBe(
      "https://www.linkedin.com/profile/add",
    );
    expect(parsed.searchParams.get("startTask")).toBe("CERTIFICATION_NAME");
    expect(parsed.searchParams.get("name")).toBe(demo.skillName);
    expect(parsed.searchParams.get("organizationName")).toBe("My AI Skill Tutor");
    expect(parsed.searchParams.get("issueYear")).toBe("2026");
    expect(parsed.searchParams.get("issueMonth")).toBe("12");
    expect(parsed.searchParams.get("certUrl")).toBe(
      "https://www.myaiskilltutor.com/verify/taylor-brooks--ai-workflow-operations",
    );
    expect(parsed.searchParams.get("certId")).toBe("MAST-ABCD-1234-EF56");
  });
});

describe("public badge resolution (demo + real gated learner records)", () => {
  test("resolves primary demo badge and demo-ai-ops alias publicly", async () => {
    const primary = await resolveVerifiedBadge("demo-ai-workflow-ops");
    const alias = await resolveVerifiedBadge("demo-ai-ops");

    expect(primary).not.toBeNull();
    expect(primary?.badgeId).toBe("demo-ai-workflow-ops");
    expect(primary?.isDemo).toBe(true);
    expect(primary?.statusLabel).toBe("Verified by My AI Skill Tutor");
    expect(primary?.profilePath).toBe("/u/demo");
    expect(alias).toEqual(primary);
  });

  test("resolves real verified learner badge and keeps verificationCode & issuedAt stable when new artifacts are added later", async () => {
    const { userId } = await seedRealVerifiedLearner({
      handle: "taylor-brooks",
      published: true,
      completeSession: true,
      addRealArtifact: true,
    });

    const initialBadges = await listVerifiedBadgesByHandle("taylor-brooks");
    expect(initialBadges).toHaveLength(1);
    const firstBadge = initialBadges[0];
    expect(firstBadge.skillName).toBe("AI Workflow Operations");
    expect(firstBadge.badgeId).toBe("taylor-brooks--ai-workflow-operations");

    // Add an unrelated second project + newer artifact later on the profile
    const unrelatedProject = createProject({
      userId,
      title: "Sales Forecast Deck",
      description: "Quarterly revenue slides.",
      state: "built",
    });
    recordProjectArtifact({
      projectId: unrelatedProject.id,
      userId,
      kind: "pptx",
      url: "/generated/sales/forecast.pptx",
      logMessage: "Published unrelated forecast deck",
      metadata: {
        source: "generated_artifact",
        contentId: "content-unrelated-999",
        label: "Sales Forecast Deck",
      },
    });

    const resolvedAfter = await resolveVerifiedBadge(
      "taylor-brooks--ai-workflow-operations",
    );
    expect(resolvedAfter).not.toBeNull();
    // Verification code and issue date MUST NOT mutate when new artifacts are added
    expect(resolvedAfter?.verificationCode).toBe(firstBadge.verificationCode);
    expect(resolvedAfter?.issuedAt).toBe(firstBadge.issuedAt);
    expect(resolvedAfter?.learnerName).toBe("Taylor Brooks");
    expect(resolvedAfter?.learnerHandle).toBe("taylor-brooks");
    expect(resolvedAfter?.profilePath).toBe("/u/taylor-brooks");
    expect(resolvedAfter?.status).toBe("verified");
    expect(resolvedAfter?.isDemo).toBe(false);
    expect(resolvedAfter?.evidence.completedModules).toContain(
      "AI Operations Triage & Escalation",
    );
    expect(resolvedAfter?.evidence.linkedProject?.title).toBe(
      "Operations Triage Workbench",
    );
    // Scoped artifact list should NOT falsely claim unrelated project artifacts belong to this skill
    expect(resolvedAfter?.evidence.artifactLabels).toContain("Ops Triage Workbench");
    expect(resolvedAfter?.evidence.artifactLabels).not.toContain(
      "Sales Forecast Deck",
    );
  });

  test("re-gates unbacked verified skills and hides unpublished profiles", async () => {
    await seedRealVerifiedLearner({
      handle: "unbacked-learner",
      published: true,
      completeSession: false,
      addRealArtifact: true,
    });
    expect(
      await resolveVerifiedBadge("unbacked-learner--ai-workflow-operations"),
    ).toBeNull();

    await seedRealVerifiedLearner({
      handle: "private-learner",
      published: false,
      completeSession: true,
      addRealArtifact: true,
    });
    expect(
      await resolveVerifiedBadge("private-learner--ai-workflow-operations"),
    ).toBeNull();
  });
});

describe("public API endpoints (/api/badges/[badgeId] and /svg)", () => {
  test("GET /api/badges/demo-ai-workflow-ops marks sample cleanly and omits LinkedIn URL", async () => {
    const res = await getBadgeJson(
      new Request("https://www.myaiskilltutor.com/api/badges/demo-ai-workflow-ops"),
      { params: Promise.resolve({ badgeId: "demo-ai-workflow-ops" }) },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.isDemo).toBe(true);
    expect(body.verified).toBe(false);
    expect(body.badge.badgeId).toBe("demo-ai-workflow-ops");
    expect(body.badge.verifyUrl).toContain("/verify/demo-ai-workflow-ops");
    expect(body.badge.svgUrl).toContain("/api/badges/demo-ai-workflow-ops/svg");
    expect(body.badge.linkedInAddUrl).toBeNull();
  });

  test("GET /api/badges/[real-learner-badge] returns verified=true and pre-filled LinkedIn URL", async () => {
    await seedRealVerifiedLearner({
      handle: "taylor-brooks",
      published: true,
      completeSession: true,
      addRealArtifact: true,
    });

    const res = await getBadgeJson(
      new Request(
        "https://www.myaiskilltutor.com/api/badges/taylor-brooks--ai-workflow-operations",
      ),
      {
        params: Promise.resolve({
          badgeId: "taylor-brooks--ai-workflow-operations",
        }),
      },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.isDemo).toBe(false);
    expect(body.verified).toBe(true);
    expect(body.badge.linkedInAddUrl).toContain(
      "https://www.linkedin.com/profile/add?",
    );
  });

  test("GET /api/badges/unknown returns HTTP 404", async () => {
    const res = await getBadgeJson(
      new Request("https://www.myaiskilltutor.com/api/badges/does-not-exist"),
      { params: Promise.resolve({ badgeId: "does-not-exist" }) },
    );
    expect(res.status).toBe(404);
  });

  test("GET /api/badges/demo-ai-workflow-ops/svg returns crisp, cacheable, self-contained SVG labeled as SAMPLE", async () => {
    const res = await getBadgeSvg(
      new Request(
        "https://www.myaiskilltutor.com/api/badges/demo-ai-workflow-ops/svg",
      ),
      { params: Promise.resolve({ badgeId: "demo-ai-workflow-ops" }) },
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/svg+xml");
    expect(res.headers.get("cache-control")).toContain("public");

    const svg = await res.text();
    expect(svg).toContain("<svg");
    expect(svg).toContain("My AI Skill Tutor");
    expect(svg).toContain("SAMPLE BADGE");
    expect(svg).toContain("AI Workflow Operations");
    expect(svg).toContain("MAST-SAMPLE-");
    expect(svg).not.toContain("@import");
    expect(svg).not.toContain("fonts.googleapis.com");
    expect(svg.toLowerCase()).not.toContain("miguel");
  });

  test("SVG renderer escapes XML-unsafe characters and marks compact demo variant as SAMPLE", async () => {
    const demo = getDemoBadgeById(DEMO_PRIMARY_BADGE_ID)!;
    const escapedSvg = renderVerifiedBadgeSvg({
      ...demo,
      skillName: `AI & <script>"Ops"</script>`,
      learnerName: `O'Reilly <Admin>`,
    });
    expect(escapedSvg).not.toContain("<script>");
    expect(escapedSvg).toContain("&lt;script&gt;");
    expect(escapedSvg).toContain("&amp;");

    const compactRes = await getBadgeSvg(
      new Request(
        "https://www.myaiskilltutor.com/api/badges/demo-ai-workflow-ops/svg?variant=compact&download=1",
      ),
      { params: Promise.resolve({ badgeId: "demo-ai-workflow-ops" }) },
    );
    expect(compactRes.status).toBe(200);
    expect(compactRes.headers.get("content-disposition")).toContain("attachment");
    const compactSvg = await compactRes.text();
    expect(compactSvg).toContain('width="420"');
    expect(compactSvg).toContain("SAMPLE BADGE");
  });
});

describe("UI components, verification page, metadata, and proxy public allowlist", () => {
  test("Demo verification page labels Sample/Showcase, sets noindex, omits credential JSON-LD, and disables Add to LinkedIn", async () => {
    const demo = getDemoBadgeById(DEMO_PRIMARY_BADGE_ID)!;
    const meta = await generateMetadata({
      params: Promise.resolve({ badgeId: DEMO_PRIMARY_BADGE_ID }),
    });
    expect(String(meta.title)).toContain("Sample");
    expect(String(meta.description)).toContain("showcase sample");
    expect(meta.robots).toEqual({ index: false, follow: false });

    const pageEl = await VerifyBadgePage({
      params: Promise.resolve({ badgeId: DEMO_PRIMARY_BADGE_ID }),
    });
    const pageHtml = renderToStaticMarkup(pageEl);
    expect(pageHtml).toContain(demo.skillName);
    expect(pageHtml).toContain(demo.learnerName);
    expect(pageHtml).toContain(`@${demo.learnerHandle}`);
    expect(pageHtml).toContain('href="/u/demo"');
    expect(pageHtml).toContain(demo.targetRole);
    expect(pageHtml).toContain(demo.verificationCode);
    expect(pageHtml).toContain("Copy Verification Link");
    expect(pageHtml).toContain("Add to LinkedIn (Earned Badges Only)");
    expect(pageHtml).not.toContain("https://www.linkedin.com/profile/add");
    expect(pageHtml).not.toContain("EducationalOccupationalCredential");
    expect(pageHtml).toContain(buildBadgeSvgPath(demo.badgeId));
    expect(pageHtml.toLowerCase()).not.toContain("miguel");
  });

  test("Real verified learner badge page renders live Add to LinkedIn link and EducationalOccupationalCredential JSON-LD", async () => {
    await seedRealVerifiedLearner({
      handle: "taylor-brooks",
      published: true,
      completeSession: true,
      addRealArtifact: true,
    });
    const badgeId = "taylor-brooks--ai-workflow-operations";
    const meta = await generateMetadata({
      params: Promise.resolve({ badgeId }),
    });
    expect(String(meta.title)).toContain("AI Workflow Operations");
    expect(meta.robots).toBeUndefined();

    const pageEl = await VerifyBadgePage({
      params: Promise.resolve({ badgeId }),
    });
    const pageHtml = renderToStaticMarkup(pageEl);
    expect(pageHtml).toContain("Verified by My AI Skill Tutor");
    expect(pageHtml).toContain("Taylor Brooks");
    expect(pageHtml).toContain('href="/u/taylor-brooks"');
    expect(pageHtml).toContain("https://www.linkedin.com/profile/add?");
    expect(pageHtml).toContain("EducationalOccupationalCredential");
    expect(pageHtml.toLowerCase()).not.toContain("miguel");
  });

  test("VerifyBadgePage calls notFound() for unknown badge IDs", async () => {
    await expect(
      VerifyBadgePage({
        params: Promise.resolve({ badgeId: "nonexistent-badge-999" }),
      }),
    ).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
  });

  test("VerifiedBadgesStrip renders checkable links and keeps linkedin.com off by default and off for demos", () => {
    const demos = getDemoBadges();
    const publicHtml = renderToStaticMarkup(
      createElement(VerifiedBadgesStrip, { badges: demos }),
    );
    expect(publicHtml).toContain(buildBadgeVerifyPath(DEMO_PRIMARY_BADGE_ID));
    expect(publicHtml).toContain("AI Workflow Operations");
    expect(publicHtml).not.toContain("linkedin.com");
    expect(publicHtml.toLowerCase()).not.toContain("miguel");

    const demoWithFlagHtml = renderToStaticMarkup(
      createElement(VerifiedBadgesStrip, {
        badges: demos,
        showLinkedInAction: true,
        showCopyAction: true,
      }),
    );
    expect(demoWithFlagHtml).not.toContain("linkedin.com");
    expect(demoWithFlagHtml).toContain("Copy link");

    const realBadge = {
      ...demos[0],
      badgeId: "taylor-brooks--ai-workflow-operations",
      verificationCode: "MAST-ABCD-1234-EF56",
      status: "verified" as const,
      isDemo: false,
    };
    const dashboardHtml = renderToStaticMarkup(
      createElement(VerifiedBadgesStrip, {
        badges: [realBadge],
        showLinkedInAction: true,
        showCopyAction: true,
      }),
    );
    expect(dashboardHtml).toContain("https://www.linkedin.com/profile/add?");
    expect(dashboardHtml).toContain("Copy link");

    const emptyHtml = renderToStaticMarkup(
      createElement(VerifiedBadgesStrip, { badges: [] }),
    );
    expect(emptyHtml).toBe("");
  });

  test("apps/web/proxy.ts allowlists /verify and /api/badges as public routes", () => {
    const proxySource = fs.readFileSync(
      path.resolve(process.cwd(), "apps/web/proxy.ts"),
      "utf8",
    );
    expect(proxySource).toContain('"/verify(.*)"');
    expect(proxySource).toContain('"/api/badges/(.*)"');
  });

  test("badges.module.css overrides global .rm a link color with crisp #ffffff on LinkedIn button", () => {
    const cssSource = fs.readFileSync(
      path.resolve(process.cwd(), "apps/web/components/badges/badges.module.css"),
      "utf8",
    );
    expect(cssSource).toContain(":global(.rm) a.linkedinBtn:link");
    expect(cssSource).toContain(":global(.rm) a.linkedinBtn:visited");
    expect(cssSource).toContain(":global(.rm) a.linkedinBtn:hover");
    expect(cssSource).toContain("color: #ffffff;");
  });
});
