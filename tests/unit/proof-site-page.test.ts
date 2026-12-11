import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import React, { createElement } from "react";
// eslint-disable-next-line import/no-relative-packages -- matches existing test convention
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { createProject, publishProfile, recordProjectArtifact, resetStateForTests, upsertUserProfile } from "@aitutor/shared";

/**
 * /u/[handle] branches: every learner (with or without a proof site), the
 * fictional examples and alex-chen-ai render through the same ProofSitePage.
 * The before -> now translations are private and never rendered. The voice
 * model and build log sections belong to other workstreams and are stubbed
 * here to check the wiring.
 */

// Foundation components (components/remap/*) rely on the automatic JSX runtime;
// vitest compiles JSX with the classic one, so give them a global React.
vi.stubGlobal("React", React);

const mocks = vi.hoisted(() => ({ getAuthSeed: vi.fn(async () => null as { userId: string } | null) }));
vi.mock("@/lib/auth", () => ({ getAuthSeed: mocks.getAuthSeed }));
vi.mock("@/components/proof/profile-voice-model-section", () => ({
  ProfileVoiceModelSection: (props: { learnerProfileId: string; handle: string; displayName: string }) =>
    createElement("section", { "data-stub": "voice-model", "data-props": JSON.stringify(props) }),
}));
vi.mock("@/components/proof/profile-model-lab-section", () => ({
  ProfileModelLabSection: (props: { learnerProfileId: string; handle: string; displayName: string }) =>
    createElement("section", { "data-stub": "model-lab", "data-props": JSON.stringify(props) }),
}));
vi.mock("@/components/proof/profile-build-log-section", () => ({
  ProfileBuildLogSection: (props: { learnerProfileId: string; handle: string; displayName: string }) =>
    createElement("section", { "data-stub": "build-log", "data-props": JSON.stringify(props) }),
}));

import PublicProfilePage, { generateMetadata } from "@/app/u/[handle]/page";
import { resetProofSiteStateForTests, upsertProofSite } from "@/lib/proof/site-store";
import { recordProofSitePublished } from "@/lib/proof/site-publication";
import { initialsFor, ProofSitePage } from "@/components/proof/site-page";
import { buildProofPageData } from "@/lib/proof/website-page-data";
import { EXAMPLE_PROFILES, demoProofSiteData } from "@/components/proof/example-profile";

async function render(handle: string) {
  const element = await PublicProfilePage({ params: Promise.resolve({ handle }) });
  return renderToStaticMarkup(element);
}

function seedLearner(options: { published?: boolean } = {}) {
  return upsertUserProfile({
    id: "learner-site-1",
    handle: "jordan-lee",
    name: "Jordan Lee",
    headline: "Model Evaluator",
    bio: "Legacy bio that the old page shows.",
    careerPathId: "quality-assurance",
    published: options.published ?? true,
    skills: [],
    tools: [],
    socialLinks: {},
  });
}

/** A saved site the learner then published from the editor (the normal live state). */
async function seedSite(overrides: Partial<Parameters<typeof upsertProofSite>[0]> = {}) {
  const site = await seedDraftSite(overrides);
  await recordProofSitePublished({ learnerProfileId: "learner-site-1", handle: "jordan-lee" });
  return site;
}

/** A saved site that was never published from the editor. */
async function seedDraftSite(overrides: Partial<Parameters<typeof upsertProofSite>[0]> = {}) {
  return upsertProofSite({
    learnerProfileId: "learner-site-1",
    careerMapId: null,
    newTitle: "Model Evaluator",
    previousRole: "QA Lead at a mobile studio, 2017 to 2025",
    tagline: "I write the tests that show where an AI system fails.",
    bio: "Eight years of game QA. Now I build evaluation sets and grading rules for AI systems.",
    translations: [
      { before: "Wrote regression suites for 3 live games", now: "Writes eval sets" },
      { before: "Triaged crash reports with engineers", now: "Triages model failures" },
    ],
    contactEmail: "jordan@example.com",
    linkedinUrl: "https://www.linkedin.com/in/jordan-lee-example/",
    ...overrides,
  });
}

beforeEach(() => {
  resetStateForTests();
  resetProofSiteStateForTests();
  mocks.getAuthSeed.mockResolvedValue(null);
});

describe("learner with a proof site", () => {
  test("renders the page: hero, sections, contact and JSON-LD; the translations stay private", async () => {
    seedLearner();
    await seedSite();
    const html = await render("jordan-lee");

    expect(html).toContain('data-testid="proof-site-page"');
    expect(html).toContain('data-variant="public"');
    expect(html).toContain("Map your own career");
    expect(html).toContain('data-testid="cta-map-career-proof-footer"');
    expect(html).toContain("Made with My AI Skill Tutor");
    expect(html).toContain(">Jordan Lee</h1>");
    expect(html).toContain(">JL</div>");
    expect(html).toContain("Model Evaluator");
    // The lede is the tagline alone: the previous role is private to the learner.
    expect(html).toContain(">I write the tests that show where an AI system fails.</p>");
    expect(html).not.toContain("QA Lead at a mobile studio");
    expect(html).not.toContain("Previously");
    expect(html).toContain("Eight years of game QA.");
    // The cheat sheet (before -> now) never reaches the public page or its JSON-LD.
    expect(html).not.toContain("Wrote regression suites for 3 live games");
    expect(html).not.toContain("Writes eval sets");
    expect(html).not.toContain("Triages model failures");
    expect(html).not.toContain("What my work is called now");
    // Contact: button to the footer, visible copyable address, no form.
    expect(html).toContain('href="#contact"');
    expect(html).toContain("Contact Jordan");
    expect(html).toContain('href="mailto:jordan@example.com"');
    expect(html).toContain(">jordan@example.com</a>");
    expect(html).toContain("Copy address");
    expect(html).not.toContain("<form");
    expect(html).toContain("https://www.linkedin.com/in/jordan-lee-example/");
    // Other workstreams' sections are rendered with the learner's ids.
    expect(html).toContain('data-stub="voice-model"');
    expect(html).toContain('data-stub="model-lab"');
    expect(html).toContain('data-stub="build-log"');
    expect(html).toContain("&quot;learnerProfileId&quot;:&quot;learner-site-1&quot;");
    expect(html).toContain("&quot;handle&quot;:&quot;jordan-lee&quot;");
    // Footer and JSON-LD.
    expect(html).toContain("Jordan Lee wrote and published this page with My AI Skill Tutor.");
    expect(html).toContain('"@type":"Person"');
    expect(html).toContain('"jobTitle":"Model Evaluator"');
    // No legacy sections, no example label.
    expect(html).not.toContain("Verified Skill Stack");
    expect(html).not.toContain("Example profile");
    // "Things I built" is omitted with no public artifacts.
    expect(html).not.toContain("Things I built");
  });

  test("lists real projects with public artifacts under Things I built", async () => {
    const profile = seedLearner();
    await seedSite();
    const project = createProject({ userId: profile.id, title: "Eval Harness", description: "Grades chatbot answers against a rubric." });
    if (!project) throw new Error("TEST_PROJECT_CREATE_FAILED");
    recordProjectArtifact({
      projectId: project.id,
      userId: profile.id,
      kind: "pdf",
      url: `/generated/${project.slug}/pdf-1.pdf`,
      logMessage: "Generated brief",
      metadata: { source: "generated_artifact", contentId: "content-site-1" },
    });
    const placeholderOnly = createProject({ userId: profile.id, title: "Placeholder Project", description: "Nothing real." });
    if (!placeholderOnly) throw new Error("TEST_PROJECT_CREATE_FAILED");
    recordProjectArtifact({
      projectId: placeholderOnly.id,
      userId: profile.id,
      kind: "website",
      url: `/generated/${placeholderOnly.slug}/website-1.html`,
      logMessage: "Legacy",
      metadata: {},
    });

    const html = await render("jordan-lee");
    expect(html).toContain("Things I built");
    expect(html).toContain("Eval Harness");
    expect(html).toContain(`/u/jordan-lee/projects/${project.slug}"`);
    expect(html).toContain(`/generated/${project.slug}/pdf-1.pdf`);
    // Nothing a stranger can open: never under Things I built, only in the plain "working on next" line.
    const built = html.slice(html.indexOf('data-testid="proof-site-built"'), html.indexOf("</section>", html.indexOf('data-testid="proof-site-built"')));
    expect(built).toContain("Eval Harness");
    expect(built).not.toContain("Placeholder Project");
    expect(html).toContain("Working on next:</span> Placeholder Project.");
  });

  test("hides contact and LinkedIn when not set, and the route strip without a previous role", async () => {
    seedLearner();
    await seedSite({ contactEmail: null, linkedinUrl: null, previousRole: null });
    const html = await render("jordan-lee");
    expect(html).not.toContain("Contact Jordan");
    expect(html).not.toContain("mailto:");
    expect(html).not.toContain(">LinkedIn<");
    expect(html).not.toContain("Previously");
  });

  test("unpublished: 404 for visitors, private preview for the owner, no JSON-LD", async () => {
    seedLearner({ published: false });
    await seedSite();
    await expect(render("jordan-lee")).rejects.toThrow();

    mocks.getAuthSeed.mockResolvedValue({ userId: "learner-site-1" });
    const html = await render("jordan-lee");
    expect(html).toContain('data-variant="preview"');
    expect(html).toContain("Private preview");
    expect(html).not.toContain("application/ld+json");
  });

  test("metadata uses the new title and tagline", async () => {
    seedLearner();
    await seedSite();
    const metadata = await generateMetadata({ params: Promise.resolve({ handle: "jordan-lee" }) });
    expect(metadata.title).toBe("Jordan Lee, Model Evaluator | My AI Skill Tutor");
    expect(metadata.description).toBe("I write the tests that show where an AI system fails.");
    // A public site's canonical is the learner's own address (lib/learner-sites.ts).
    expect(metadata.alternates?.canonical).toBe("https://jordan-lee.myaiskilltutor.app");
    expect(JSON.stringify(metadata.openGraph)).toContain("/api/og/profile/jordan-lee");
  });
});

describe("profile public before the proof site existed (draft vs live)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test("a saved but never published site does not replace the public page, and its contact email stays private", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-20T10:00:00.000Z"));
    seedLearner();
    publishProfile("learner-site-1"); // published long before the proof site
    vi.setSystemTime(new Date("2026-11-25T10:00:00.000Z"));
    await seedDraftSite();

    const html = await render("jordan-lee");
    // Visitors get the page built from the profile, not the draft site.
    expect(html).toContain("Legacy bio that the old page shows.");
    expect(html).not.toContain("jordan@example.com");
    expect(html).not.toContain("I write the tests that show where an AI system fails.");
    const metadata = await generateMetadata({ params: Promise.resolve({ handle: "jordan-lee" }) });
    expect(metadata.title).toBe("Jordan Lee | My AI Skill Tutor Profile");
  });

  test("the owner previews the draft; no JSON-LD", async () => {
    seedLearner();
    await seedDraftSite();
    mocks.getAuthSeed.mockResolvedValue({ userId: "learner-site-1" });
    const html = await render("jordan-lee");
    expect(html).toContain('data-variant="preview"');
    expect(html).toContain("Private preview");
    expect(html).not.toContain("application/ld+json");
    // Metadata never uses the draft, even for the owner.
    const metadata = await generateMetadata({ params: Promise.resolve({ handle: "jordan-lee" }) });
    expect(metadata.title).toBe("Jordan Lee | My AI Skill Tutor Profile");
  });

  test("after an explicit publish the site is the public page; a later publish of the profile also counts", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-25T10:00:00.000Z"));
    seedLearner();
    await seedDraftSite();
    vi.setSystemTime(new Date("2026-11-25T10:05:00.000Z"));
    await recordProofSitePublished({ learnerProfileId: "learner-site-1", handle: "jordan-lee" });
    const html = await render("jordan-lee");
    expect(html).toContain('data-variant="public"');
    expect(html).toContain('href="mailto:jordan@example.com"');

    resetStateForTests();
    resetProofSiteStateForTests();
    vi.setSystemTime(new Date("2026-11-25T11:00:00.000Z"));
    seedLearner();
    await seedDraftSite();
    vi.setSystemTime(new Date("2026-11-25T11:05:00.000Z"));
    publishProfile("learner-site-1");
    expect(await render("jordan-lee")).toContain('data-variant="public"');
  });
});

describe("learner without a proof site", () => {
  test("renders the same page from the profile, with the profile's metadata and JSON-LD", async () => {
    seedLearner();
    const html = await render("jordan-lee");
    expect(html).toContain('data-testid="proof-site-page"');
    expect(html).toContain('data-variant="public"');
    expect(html).toContain("Legacy bio that the old page shows.");
    expect(html).toContain('data-testid="cta-map-career-profile"');
    expect(html).toContain('"@type":"Person"');
    expect(html).not.toContain("Verified Skill Stack");
    const metadata = await generateMetadata({ params: Promise.resolve({ handle: "jordan-lee" }) });
    expect(metadata.title).toBe("Jordan Lee | My AI Skill Tutor Profile");
  });

  test("alex-chen-ai still resolves, labelled as an example, through the same page", async () => {
    const html = await render("alex-chen-ai");
    expect(html).toContain('data-variant="example"');
    expect(html).toContain("Example profile");
    expect(html).toContain("AI skills assessment");
    const metadata = await generateMetadata({ params: Promise.resolve({ handle: "alex-chen-ai" }) });
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });
});

describe("maya-ortiz example", () => {
  test("renders from the example map, clearly labelled, with no before -> now rows", async () => {
    const html = await render("maya-ortiz");
    expect(html).toContain('data-variant="example"');
    expect(html).toContain('data-site-style="studio"');
    expect(html).toContain('data-testid="example-profile-label"');
    expect(html).toContain("Example profile");
    expect(html).toContain(">Maya Ortiz</h1>");
    // The posted title of her top match on EXAMPLE_CAREER_MAP, no coined one.
    expect(html).toContain('data-testid="proof-site-title">Product Marketing Manager</p>');
    expect(html).not.toContain("Go-to-Market Engineer");
    // No previous role on an example page either.
    expect(html).not.toContain("Previously");
    expect(html).not.toContain("in games publishing, 2018 to 2025");
    // The map's translations are private, so the example shows none.
    expect(html).not.toContain("Planned 4 global game launches");
    expect(html).not.toContain("Planning go-to-market launches");
    expect(html).toContain("Launch-day agent workflow");
    // Three build log titles, not links to missing pages.
    expect(html).toContain("I turned our launch checklist into one agent workflow");
    expect(html).toContain("24 emails later, the model stopped saying “exciting”");
    expect(html).not.toContain("/u/maya-ortiz/log/");
    // Fictional: says so, no live model form, no JSON-LD person, no other workstream sections.
    expect(html).toContain("Maya Ortiz is a fictional person");
    expect(html).not.toContain("Kiteborne");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("application/ld+json");
    expect(html).not.toContain('data-stub="voice-model"');
    expect(html).not.toContain('data-stub="model-lab"');
    expect(html).not.toContain("linkedin.com");
  });

  test("metadata is labelled as an example", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ handle: "maya-ortiz" }) });
    expect(String(metadata.title)).toMatch(/^Example profile: Maya Ortiz, Product Marketing Manager/);
    expect(metadata.alternates?.canonical).toBe("/u/maya-ortiz");
  });
});

describe("new example profiles", () => {
  test("each renders in its own style, says the person is fictional, and is labelled in metadata", async () => {
    const expected = {
      "renee-alvarez": ["ledger", "Accounts Payable Specialist", "Renee Alvarez is a fictional person"],
      "marcus-bell": ["signal", "Customer Support Specialist", "Marcus Bell is a fictional person"],
      "dana-kowalski": ["grid", "Maintenance Technician", "Dana Kowalski is a fictional person"],
    } as const;
    for (const [handle, [style, title, fictional]] of Object.entries(expected)) {
      const html = await render(handle);
      expect(html).toContain(`data-site-style="${style}"`);
      expect(html).toContain(`data-testid="proof-site-title">${title}</p>`);
      expect(html).toContain('data-testid="example-profile-label"');
      expect(html).toContain(fictional);
      expect(html).toContain("Things I built");
      expect(html).toContain('data-testid="profile-build-log"');
      expect(html).not.toContain("application/ld+json");
      const metadata = await generateMetadata({ params: Promise.resolve({ handle }) });
      expect(String(metadata.title)).toBe(`Example profile: ${title === "Accounts Payable Specialist" ? "Renee Alvarez" : title === "Customer Support Specialist" ? "Marcus Bell" : "Dana Kowalski"}, ${title} | My AI Skill Tutor`);
      expect(metadata.alternates?.canonical).toBe(`/u/${handle}`);
    }
  });

  test("/u/demo still resolves with its style switcher", async () => {
    const html = await render("demo");
    expect(html).toContain('data-testid="proof-theme-switcher"');
    expect(html).toContain("Jordan Ellis");
  });
});

describe("helpers", () => {
  test("initials", () => {
    expect(initialsFor("Maya Ortiz")).toBe("MO");
    expect(initialsFor("cher")).toBe("C");
    expect(initialsFor("  ")).toBe("?");
  });
});

describe("the previous role is never public", () => {
  const PREVIOUS = "QA Lead at a mobile studio, 2017 to 2025";

  test("a live page, its metadata and its JSON-LD leave out the saved previous role", async () => {
    seedLearner();
    await seedSite({ previousRole: PREVIOUS });
    const html = await render("jordan-lee");
    expect(html).not.toContain("QA Lead");
    expect(html).not.toContain("mobile studio");
    expect(html).not.toContain("Previously");
    expect(html).not.toMatch(/formerly|background in/i);
    const metadata = await generateMetadata({ params: Promise.resolve({ handle: "jordan-lee" }) });
    expect(JSON.stringify(metadata)).not.toContain("QA Lead");
  });

  test("the page data never carries it, so the owner preview (Website Builder) cannot show it", async () => {
    const profile = seedLearner();
    const site = await seedDraftSite({ previousRole: PREVIOUS });
    const data = buildProofPageData({ profile, site, projects: [] });
    expect(data).not.toHaveProperty("previousRole");
    expect(JSON.stringify(data)).not.toContain("QA Lead");
    for (const variant of ["public", "preview"] as const) {
      const html = renderToStaticMarkup(createElement(ProofSitePage, { data, variant, footerNote: "" }));
      expect(html).toContain("I write the tests that show where an AI system fails.");
      expect(html).not.toContain("QA Lead");
      expect(html).not.toContain("Previously");
    }
  });

  test("a previous role smuggled into the page data is still not rendered", () => {
    const data = { ...demoProofSiteData(), previousRole: PREVIOUS };
    const html = renderToStaticMarkup(createElement(ProofSitePage, { data, variant: "public", footerNote: "" }));
    expect(html).not.toContain("QA Lead");
    expect(html).not.toContain("Previously");
  });

  test("no example profile or the demo has a previous role or a Previously line", async () => {
    const oldTitles = ["Accounts Payable Clerk", "Call Centre Representative", "Maintenance Mechanic", "Regional Retail Operations Manager", "games publishing, 2018 to 2025"];
    for (const example of EXAMPLE_PROFILES) {
      expect(example.data()).not.toHaveProperty("previousRole");
      const html = await render(example.handle);
      expect(html).not.toContain("Previously");
      for (const title of oldTitles) expect(html).not.toContain(title);
    }
    expect(demoProofSiteData()).not.toHaveProperty("previousRole");
    const demo = await render("demo");
    expect(demo).not.toContain("Previously");
    for (const title of oldTitles) expect(demo).not.toContain(title);
  });
});
