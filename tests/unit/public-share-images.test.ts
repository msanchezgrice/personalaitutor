import { beforeEach, describe, expect, test, vi } from "vitest";
import React from "react";
// eslint-disable-next-line import/no-relative-packages -- matches existing test convention
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { createProject, resetStateForTests, upsertUserProfile } from "@aitutor/shared";

/**
 * Share images (Open Graph / Twitter) for a learner's public profile and
 * project pages: real 1200x630 PNGs listed first in the page metadata, never
 * the learner's private "before -> now" title pair.
 */

const { authSeedMock, getProofSiteMock, isProofSiteLiveMock, getWebsiteMock, latestMapMock, mapTitleMock } = vi.hoisted(() => ({
  latestMapMock: vi.fn(async () => null as unknown),
  mapTitleMock: vi.fn(() => null as string | null),
  authSeedMock: vi.fn(async () => null as { userId: string } | null),
  getProofSiteMock: vi.fn(async () => null as unknown),
  isProofSiteLiveMock: vi.fn(async () => false),
  getWebsiteMock: vi.fn(async () => null as unknown),
}));
vi.mock("@/lib/auth", () => ({ getAuthSeed: authSeedMock }));
vi.mock("@/lib/proof/site-store", () => ({ getProofSite: getProofSiteMock }));
vi.mock("@/lib/proof/site-publication", () => ({ isProofSiteLive: isProofSiteLiveMock }));
vi.mock("@/lib/proof/website-store", () => ({ getProofWebsiteConfig: getWebsiteMock }));
vi.mock("@/lib/career-map/store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/career-map/store")>()),
  getLatestCareerMapForProfile: latestMapMock,
}));
vi.mock("@/lib/proof/website-page-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/proof/website-page-data")>()),
  careerMapPostedTitle: mapTitleMock,
}));
vi.stubGlobal("React", React);

import { generateMetadata as profileMetadata } from "@/app/u/[handle]/page";
import { generateMetadata as projectMetadata } from "@/app/u/[handle]/projects/[projectSlug]/page";
import { GET as profileImage } from "@/app/api/og/profile/[handle]/image/route";
import { GET as projectImage } from "@/app/api/og/project/[handle]/[projectSlug]/image/route";
import { GET as profileSvg } from "@/app/api/og/profile/[handle]/route";
import { profileShareImageElement, projectShareImageElement } from "@/components/proof/share-image";
import { publicProfileShareTitle } from "@/lib/og/public-share";

function seed() {
  const profile = upsertUserProfile({
    id: "user-share-1",
    handle: "share-builder",
    name: "Share Builder",
    headline: "Support Operations Specialist",
    bio: "Building AI proof in public.",
    published: true,
    skills: [],
  });
  const project = createProject({
    userId: profile.id,
    title: "Refund Triage Copilot",
    description: "Sorts refund tickets by policy and drafts the first reply for a human to check.",
  });
  if (!project) throw new Error("TEST_PROJECT_CREATE_FAILED");
  return { profile, project };
}

function pngSize(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

type OgImage = { url: string; width?: number; height?: number; type?: string; alt?: string };

beforeEach(() => {
  resetStateForTests();
  vi.clearAllMocks();
  authSeedMock.mockResolvedValue(null);
  getProofSiteMock.mockResolvedValue(null);
  isProofSiteLiveMock.mockResolvedValue(false);
  getWebsiteMock.mockResolvedValue(null);
});

describe("profile share image", () => {
  test("returns a 1200x630 PNG for a published profile", async () => {
    const { profile } = seed();
    const res = await profileImage(new Request("http://localhost/x"), { params: Promise.resolve({ handle: profile.handle }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toContain("max-age=");
    expect(pngSize(new Uint8Array(await res.arrayBuffer()))).toEqual({ width: 1200, height: 630 });
  }, 30_000);

  test("fails safe with a 404 for unknown or unpublished profiles", async () => {
    const unknown = await profileImage(new Request("http://localhost/x"), { params: Promise.resolve({ handle: "nobody-here" }) });
    expect(unknown.status).toBe(404);
    upsertUserProfile({ id: "user-share-private", handle: "share-private", name: "Private", published: false, skills: [] });
    const hidden = await profileImage(new Request("http://localhost/x"), { params: Promise.resolve({ handle: "share-private" }) });
    expect(hidden.status).toBe(404);
  });

  test("shows the name and the public title, never the private before -> now pair", async () => {
    const { profile } = seed();
    getProofSiteMock.mockResolvedValue({
      learnerProfileId: profile.id,
      newTitle: "AI Support Operations Lead",
      previousRole: "Retail Store Manager",
      tagline: "",
      bio: "",
      createdAt: new Date().toISOString(),
    });
    isProofSiteLiveMock.mockResolvedValue(true);
    const title = await publicProfileShareTitle(profile);
    expect(title).toBe("AI Support Operations Lead");
    const html = renderToStaticMarkup(profileShareImageElement({ name: profile.name, title, url: "share-builder.example" }));
    expect(html).toContain("Share Builder");
    expect(html).toContain("AI Support Operations Lead");
    expect(html).not.toContain("Retail Store Manager");
  });

  test("with no live site, the image uses the Career Map's posted title, as the page does", async () => {
    const { profile } = seed();
    getProofSiteMock.mockResolvedValue(null);
    latestMapMock.mockResolvedValue({ map: { primary: {} } });
    mapTitleMock.mockReturnValue("AI Support Operations Manager");
    expect(await publicProfileShareTitle(profile)).toBe("AI Support Operations Manager");
    latestMapMock.mockResolvedValue(null);
    mapTitleMock.mockReturnValue(null);
    // No map: no title, never the onboarding headline (it can be the old job title).
    expect(await publicProfileShareTitle(profile)).toBe("");
  });

  test("a draft proof site never reaches the image, and neither does the profile headline", async () => {
    const { profile } = seed();
    getProofSiteMock.mockResolvedValue({ learnerProfileId: profile.id, newTitle: "Draft Title", previousRole: "Old", createdAt: new Date().toISOString() });
    isProofSiteLiveMock.mockResolvedValue(false);
    expect(await publicProfileShareTitle(profile)).toBe("");
  });

  test("page metadata lists the PNG first in openGraph and twitter", async () => {
    const { profile } = seed();
    const metadata = await profileMetadata({ params: Promise.resolve({ handle: profile.handle }) });
    const images = metadata.openGraph?.images as OgImage[];
    expect(images[0]).toMatchObject({
      url: `/api/og/profile/${profile.handle}/image`,
      width: 1200,
      height: 630,
      type: "image/png",
    });
    expect(images.some((image) => image.type === "image/svg+xml")).toBe(false);
    const twitter = metadata.twitter as { card?: string; images?: Array<string | OgImage> };
    expect(twitter.card).toBe("summary_large_image");
    const firstTwitter = twitter.images?.[0];
    expect(typeof firstTwitter === "string" ? firstTwitter : firstTwitter?.url).toBe(`/api/og/profile/${profile.handle}/image`);
  });

  test("the old SVG route keeps working for links that already point at it", async () => {
    const { profile } = seed();
    const res = await profileSvg(new Request("http://localhost/x"), { params: Promise.resolve({ handle: profile.handle }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/svg+xml");
  });
});

describe("project share image", () => {
  test("returns a 1200x630 PNG for a project on a published profile", async () => {
    const { profile, project } = seed();
    const res = await projectImage(new Request("http://localhost/x"), {
      params: Promise.resolve({ handle: profile.handle, projectSlug: project.slug }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(pngSize(new Uint8Array(await res.arrayBuffer()))).toEqual({ width: 1200, height: 630 });
  }, 30_000);

  test("fails safe with a 404 for an unknown project or someone else's project", async () => {
    const { profile, project } = seed();
    const missing = await projectImage(new Request("http://localhost/x"), {
      params: Promise.resolve({ handle: profile.handle, projectSlug: "not-a-project" }),
    });
    expect(missing.status).toBe(404);
    upsertUserProfile({ id: "user-share-2", handle: "other-builder", name: "Other", published: true, skills: [] });
    const foreign = await projectImage(new Request("http://localhost/x"), {
      params: Promise.resolve({ handle: "other-builder", projectSlug: project.slug }),
    });
    expect(foreign.status).toBe(404);
  });

  test("the builder line uses the public title, not the onboarding job title", async () => {
    const { profile, project } = seed();
    latestMapMock.mockResolvedValue({ map: { primary: {} } });
    mapTitleMock.mockReturnValue("AI Support Operations Manager");
    const res = await projectImage(new Request("http://localhost/x"), {
      params: Promise.resolve({ handle: profile.handle, projectSlug: project.slug }),
    });
    expect(res.status).toBe(200);
    // The route asked for the learner's public title (their Career Map's posted title here).
    expect(latestMapMock).toHaveBeenCalledWith(profile.id);
    expect(mapTitleMock).toHaveBeenCalled();
  }, 30_000);

  test("two learners with the same project slug each get their own image", async () => {
    const { profile, project } = seed();
    const other = upsertUserProfile({ id: "user-share-3", handle: "same-slug-builder", name: "Same Slug", published: true, skills: [] });
    const twin = createProject({ userId: other.id, title: project.title, description: "Another learner's build with the same name." });
    if (!twin) throw new Error("TEST_PROJECT_CREATE_FAILED");
    for (const [handle, slug] of [[profile.handle, project.slug], [other.handle, twin.slug]] as const) {
      const res = await projectImage(new Request("http://localhost/x"), { params: Promise.resolve({ handle, projectSlug: slug }) });
      expect(res.status, handle).toBe(200);
    }
  }, 30_000);

  test("a stray percent sign in the address is a 404, not a server error", async () => {
    const bad = await projectImage(new Request("http://localhost/x"), { params: Promise.resolve({ handle: "a%b", projectSlug: "%E0%A4%A" }) });
    expect(bad.status).toBe(404);
    const badProfile = await profileImage(new Request("http://localhost/x"), { params: Promise.resolve({ handle: "%E0%A4%A" }) });
    expect(badProfile.status).toBe(404);
  });

  test("shows the project title, one line and the builder", () => {
    const html = renderToStaticMarkup(
      projectShareImageElement({
        title: "Refund Triage Copilot",
        line: "Sorts refund tickets by policy.",
        builder: "Share Builder · Support Operations Specialist",
        url: "share-builder.example/projects/refund-triage-copilot",
      }),
    );
    expect(html).toContain("Refund Triage Copilot");
    expect(html).toContain("Sorts refund tickets by policy.");
    expect(html).toContain("Share Builder");
  });

  test("page metadata lists the PNG first in openGraph and twitter", async () => {
    const { profile, project } = seed();
    const metadata = await projectMetadata({ params: Promise.resolve({ handle: profile.handle, projectSlug: project.slug }) });
    const images = metadata.openGraph?.images as OgImage[];
    expect(images[0]).toMatchObject({
      url: `/api/og/project/${profile.handle}/${project.slug}/image`,
      width: 1200,
      height: 630,
      type: "image/png",
    });
    expect(images.some((image) => image.type === "image/svg+xml")).toBe(false);
    const twitter = metadata.twitter as { card?: string; images?: Array<string | OgImage> };
    expect(twitter.card).toBe("summary_large_image");
    const firstTwitter = twitter.images?.[0];
    expect(typeof firstTwitter === "string" ? firstTwitter : firstTwitter?.url).toBe(
      `/api/og/project/${profile.handle}/${project.slug}/image`,
    );
  });
});
