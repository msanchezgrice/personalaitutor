import { beforeEach, describe, expect, test, vi } from "vitest";
import React, { createElement } from "react";
// eslint-disable-next-line import/no-relative-packages -- matches existing test convention
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { createProject, recordProjectArtifact, resetStateForTests, upsertUserProfile, type UserProfile } from "@aitutor/shared";

/**
 * O1 (secret weapon): `profile.headline` is written by the legacy onboarding
 * intake from the person's *current* job title. A public page, its metadata,
 * its JSON-LD and its share images may only show a title the person chose for
 * public display (proof site / website target title) or the posted title on
 * their Career Map. With neither, no title at all: never the old one.
 */

vi.stubGlobal("React", React);

const mocks = vi.hoisted(() => ({
  getAuthSeed: vi.fn(async () => null as { userId: string } | null),
  latestMap: vi.fn(async () => null as unknown),
}));
vi.mock("@/lib/auth", () => ({ getAuthSeed: mocks.getAuthSeed }));
vi.mock("@/lib/career-map/store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/career-map/store")>()),
  getLatestCareerMapForProfile: mocks.latestMap,
}));
vi.mock("@/components/proof/profile-voice-model-section", () => ({
  ProfileVoiceModelSection: () => createElement("section", { "data-stub": "voice-model" }),
}));
vi.mock("@/components/proof/profile-model-lab-section", () => ({
  ProfileModelLabSection: () => createElement("section", { "data-stub": "model-lab" }),
}));
vi.mock("@/components/proof/profile-build-log-section", () => ({
  ProfileBuildLogSection: () => createElement("section", { "data-stub": "build-log" }),
}));

import PublicProfilePage, { generateMetadata } from "@/app/u/[handle]/page";
import PublicProjectPage, { generateMetadata as projectMetadata } from "@/app/u/[handle]/projects/[projectSlug]/page";
import { GET as profileSvg } from "@/app/api/og/profile/[handle]/route";
import { GET as profileApi } from "@/app/api/profile/[handle]/route";
import { resetProofSiteStateForTests } from "@/lib/proof/site-store";
import { buildProofPageData, publicLearnerTitle } from "@/lib/proof/website-page-data";
import { publicProfileShareTitle } from "@/lib/og/public-share";
import { buildVerifiedBadgesForLearner } from "@/lib/badges/resolve-badge";

const OLD_TITLE = "Store Manager";

function seedLearnerWithOldTitle(): UserProfile {
  return upsertUserProfile({
    id: "learner-old-title",
    handle: "old-title-learner",
    name: "Pat Example",
    headline: OLD_TITLE,
    bio: "Building proof in public.",
    careerPathId: "product-management",
    published: true,
    skills: [],
    tools: [],
    socialLinks: {},
  });
}

beforeEach(() => {
  resetStateForTests();
  resetProofSiteStateForTests();
  mocks.getAuthSeed.mockResolvedValue(null);
  mocks.latestMap.mockResolvedValue(null);
});

describe("public title with no proof site and no Career Map", () => {
  test("page data carries no title rather than the old one", () => {
    const profile = seedLearnerWithOldTitle();
    const data = buildProofPageData({ profile, site: null, projects: [] });
    expect(data.newTitle).toBe("");
    expect(publicLearnerTitle({})).toBe("");
  });

  test("the rendered page, its metadata and its JSON-LD never print the old title", async () => {
    seedLearnerWithOldTitle();
    const element = await PublicProfilePage({ params: Promise.resolve({ handle: "old-title-learner" }) });
    const html = renderToStaticMarkup(element);
    expect(html).toContain("Pat Example");
    expect(html).not.toContain(OLD_TITLE);
    expect(html).not.toContain('data-testid="proof-site-title"');
    const ld = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    expect(ld.length).toBeGreaterThan(0);
    for (const block of ld) expect(block).not.toContain(OLD_TITLE);

    const metadata = await generateMetadata({ params: Promise.resolve({ handle: "old-title-learner" }) });
    expect(JSON.stringify(metadata)).not.toContain(OLD_TITLE);
  });

  test("share images, the legacy SVG card and the project page never print it", async () => {
    const profile = seedLearnerWithOldTitle();
    expect(await publicProfileShareTitle(profile)).toBe("");

    const svg = await profileSvg(new Request("http://localhost/x"), { params: Promise.resolve({ handle: profile.handle }) });
    expect(await svg.text()).not.toContain(OLD_TITLE);

    const project = createProject({ userId: profile.id, title: "Shift Planner", description: "Builds a weekly shift plan." });
    if (!project) throw new Error("TEST_PROJECT_CREATE_FAILED");
    recordProjectArtifact({ projectId: project.id, kind: "website", url: "https://example.com/shift" } as never);
    const projectParams = { params: Promise.resolve({ handle: profile.handle, projectSlug: project.slug }) };
    expect(JSON.stringify(await projectMetadata(projectParams))).not.toContain(OLD_TITLE);
    const projectHtml = renderToStaticMarkup(await PublicProjectPage(projectParams));
    expect(projectHtml).toContain("Shift Planner");
    expect(projectHtml).not.toContain(OLD_TITLE);
  });

  test("the public profile API does not hand the headline to other visitors", async () => {
    seedLearnerWithOldTitle();
    const res = await profileApi(new Request("http://localhost/api/profile/old-title-learner") as never, {
      params: Promise.resolve({ handle: "old-title-learner" }),
    });
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(JSON.stringify(body)).not.toContain(OLD_TITLE);
  });

  test("a verified badge's target role never falls back to the old title", () => {
    const profile = seedLearnerWithOldTitle();
    const badges = buildVerifiedBadgesForLearner({
      profile,
      projects: [],
      proof: { skills: [{ skill: "Prompt design", status: "verified", evidenceCount: 1 }], artifacts: [], activity: null } as never,
    });
    expect(badges).toHaveLength(1);
    expect(JSON.stringify(badges)).not.toContain(OLD_TITLE);
  });
});

describe("public title order", () => {
  test("website target title, then the proof site title, then the map's posted title", () => {
    expect(publicLearnerTitle({ website: { targetTitle: "Designed Title" }, site: { newTitle: "Site Title" } })).toBe("Designed Title");
    expect(publicLearnerTitle({ website: { targetTitle: " " }, site: { newTitle: "Site Title" } })).toBe("Site Title");
  });

  test("with a linked Career Map the page shows the map's posted title, not the old one", async () => {
    seedLearnerWithOldTitle();
    mocks.latestMap.mockResolvedValue({
      map: { person: { previousTitle: OLD_TITLE }, primary: { titleId: "operations-manager" }, alternates: [], translations: [] },
    });
    const html = renderToStaticMarkup(await PublicProfilePage({ params: Promise.resolve({ handle: "old-title-learner" }) }));
    expect(html).toContain("Operations Manager");
    expect(html).not.toContain(OLD_TITLE);
  });
});
