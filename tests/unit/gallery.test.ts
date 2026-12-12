import { readFileSync } from "node:fs";
import path from "node:path";
import React from "react";
import { describe, expect, test, vi } from "vitest";
// eslint-disable-next-line import/no-relative-packages -- matches existing test convention
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";

// The rm components rely on the automatic JSX runtime; vitest compiles JSX with the classic one.
vi.stubGlobal("React", React);

const mocks = vi.hoisted(() => ({ listGallerySites: vi.fn(async () => [] as unknown[]) }));
vi.mock("@/lib/gallery-data", () => ({ listGallerySites: mocks.listGallerySites }));

import {
  GALLERY_FULL_THRESHOLD,
  buildGalleryEntries,
  galleryIsSparse,
  isGalleryCandidate,
  type GalleryProfile,
  type GalleryRow,
  type GallerySite,
} from "@/lib/gallery";
import GalleryPage from "@/app/gallery/page";

const root = process.cwd();
const read = (file: string) => readFileSync(path.resolve(root, file), "utf8");
const DOMAIN = "myaiskilltutor.app";

function profile(handle: string, overrides: Partial<GalleryProfile> = {}): GalleryProfile {
  return { learnerProfileId: `id_${handle}`, handle, name: `Name ${handle}`, published: true, ...overrides };
}

function site(overrides: Partial<GallerySite> = {}): GallerySite {
  return {
    newTitle: "Model Evaluator",
    tagline: "I write the tests that show where an AI system fails.",
    translations: [
      { before: "Wrote regression suites", now: "Writes eval sets" },
      { before: "Triaged crash reports", now: "Triages model failures" },
      { before: "Ran release checklists", now: "Runs AI launch checks" },
    ],
    ...overrides,
  };
}

function row(handle: string, overrides: Partial<GalleryRow> = {}, profileOverrides: Partial<GalleryProfile> = {}): GalleryRow {
  return { profile: profile(handle, profileOverrides), site: site(), live: true, ...overrides };
}

describe("gallery candidates (talent-list visibility + exclusions)", () => {
  test("published real learners are candidates", () => {
    expect(isGalleryCandidate(profile("jordan-lee"))).toBe(true);
  });

  test("unpublished profiles are not", () => {
    expect(isGalleryCandidate(profile("jordan-lee", { published: false }))).toBe(false);
  });

  test("test and QA accounts are not (isSyntheticOrQaHandle)", () => {
    for (const handle of ["e2e-flow-user", "test-user-0001", "quiz-user", "qa-smoke-run", "playwright-check", "audit-user", "prod-audit-1772511546163"]) {
      expect(isGalleryCandidate(profile(handle)), handle).toBe(false);
    }
  });

  test("the fictional examples are never listed as real", () => {
    expect(isGalleryCandidate(profile("maya-ortiz", { name: "Maya Ortiz" }))).toBe(false);
    expect(isGalleryCandidate(profile("alex-chen-ai", { name: "Alex Chen" }))).toBe(false);
    for (const handle of ["renee-alvarez", "marcus-bell", "dana-kowalski"]) {
      expect(isGalleryCandidate(profile(handle)), handle).toBe(false);
    }
  });

  test("handles that cannot be a subdomain, and nameless profiles, are left out", () => {
    expect(isGalleryCandidate(profile("Bad_Handle"))).toBe(false);
    expect(isGalleryCandidate(profile(""))).toBe(false);
    expect(isGalleryCandidate(profile("jordan-lee", { name: "  " }))).toBe(false);
  });
});

describe("gallery entries", () => {
  test("only live proof sites are listed, linked at the learner's subdomain", () => {
    const entries = buildGalleryEntries(
      [
        row("jordan-lee"),
        row("draft-only", { live: false }),
        row("no-site", { site: null, live: false }),
        row("e2e-flow-user"),
        row("maya-ortiz"),
        row("hidden", {}, { published: false }),
      ],
      { domain: DOMAIN },
    );
    expect(entries.map((entry) => entry.handle)).toEqual(["jordan-lee"]);
    expect(entries[0]).toEqual({
      handle: "jordan-lee",
      name: "Name jordan-lee",
      title: "Model Evaluator",
      tagline: "I write the tests that show where an AI system fails.",
      url: "https://jordan-lee.myaiskilltutor.app",
    });
  });

  test("no padding: a site without a title is skipped; the private translations never reach a card", () => {
    const entries = buildGalleryEntries(
      [row("no-title", { site: site({ newTitle: "  " }) }), row("plain", { site: site({ translations: [], tagline: "" }) })],
      { domain: DOMAIN },
    );
    expect(entries.map((entry) => entry.handle)).toEqual(["plain"]);
    expect(entries[0]?.tagline).toBe("");
    expect(JSON.stringify(buildGalleryEntries([row("with-rows")], { domain: DOMAIN }))).not.toContain("Writes eval sets");
  });

  test("one card per handle, and the limit holds", () => {
    const entries = buildGalleryEntries([row("a-one"), row("a-one"), row("b-two"), row("c-three")], { domain: DOMAIN, limit: 2 });
    expect(entries.map((entry) => entry.handle)).toEqual(["a-one", "b-two"]);
  });

  test("fewer than three real sites counts as sparse", () => {
    expect(GALLERY_FULL_THRESHOLD).toBe(3);
    expect(galleryIsSparse(0)).toBe(true);
    expect(galleryIsSparse(2)).toBe(true);
    expect(galleryIsSparse(3)).toBe(false);
  });
});

describe("listGallerySites (data)", () => {
  test("checks each eligible learner's proof site with the /u/{handle} rules and drops failures", async () => {
    const { listGallerySites } = await vi.importActual<typeof import("@/lib/gallery-data")>("@/lib/gallery-data");
    const checked: string[] = [];
    const entries = await listGallerySites({
      domain: DOMAIN,
      listPublishedProfiles: async () => [profile("jordan-lee"), profile("e2e-flow-user"), profile("broken-read"), profile("still-draft")],
      getProofSite: async (id) => {
        checked.push(id);
        if (id === "id_broken-read") throw new Error("read failed");
        return { ...site(), learnerProfileId: id, careerMapId: null, previousRole: null, bio: "", contactEmail: null, linkedinUrl: null, createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" };
      },
      isProofSiteLive: async ({ site: s, profilePublished }) => profilePublished && s.learnerProfileId !== "id_still-draft",
    });
    expect(entries.map((entry) => entry.handle)).toEqual(["jordan-lee"]);
    // Test accounts are filtered before any proof-site read.
    expect(checked).not.toContain("id_e2e-flow-user");
  });

  test("a failed profile read gives an empty gallery, not an error", async () => {
    const { listGallerySites } = await vi.importActual<typeof import("@/lib/gallery-data")>("@/lib/gallery-data");
    const entries = await listGallerySites({
      domain: DOMAIN,
      listPublishedProfiles: async () => {
        throw new Error("down");
      },
      getProofSite: async () => null,
      isProofSiteLive: async () => false,
    });
    expect(entries).toEqual([]);
  });
});

describe("/gallery page", () => {
  test("with no real sites: an honest line and the labelled example in the grid's place", async () => {
    mocks.listGallerySites.mockResolvedValueOnce([]);
    const html = renderToStaticMarkup(await GalleryPage());
    expect(html).toContain("Sites learners built");
    expect(html).toContain('data-testid="gallery-sparse-note"');
    expect(html).toContain("Learner sites show up here as soon as their owners publish them.");
    expect(html).not.toContain('data-testid="gallery-site"');
    expect(html).toContain('data-testid="gallery-example-preview"');
    expect(html).toContain("Example · fictional person");
    // All four fictional examples, each labelled.
    for (const handle of ["maya-ortiz", "renee-alvarez", "marcus-bell", "dana-kowalski"]) {
      expect(html).toContain(`href="/u/${handle}"`);
      expect(html).toContain(`data-portrait="${handle}"`);
    }
    expect(html.match(/data-testid="gallery-example-preview"/g)).toHaveLength(4);
  });

  test("real sites link to their subdomain; under three still shows the line", async () => {
    mocks.listGallerySites.mockResolvedValueOnce(buildGalleryEntries([row("jordan-lee")], { domain: DOMAIN }));
    const html = renderToStaticMarkup(await GalleryPage());
    expect(html).toContain('href="https://jordan-lee.myaiskilltutor.app"');
    expect(html).toContain("Name jordan-lee");
    expect(html).not.toContain("Writes eval sets");
    expect(html).toContain('href="/u/renee-alvarez"');
    expect(html).toContain("This is the one site learners have published so far.");
  });

  test("three or more: no sparse line", async () => {
    mocks.listGallerySites.mockResolvedValueOnce(buildGalleryEntries([row("a-one"), row("b-two"), row("c-three")], { domain: DOMAIN }));
    const html = renderToStaticMarkup(await GalleryPage());
    expect(html).not.toContain('data-testid="gallery-sparse-note"');
  });

  test("is in the sitemap, the header and footer nav, and stays public in the proxy", () => {
    expect(read("apps/web/app/sitemap.ts")).toContain("`${appBaseUrl}/gallery`");
    const chrome = read("apps/web/components/remap/site-chrome.tsx");
    expect(chrome).toContain('href: "/gallery"');
    expect(chrome).toContain('{ href: "/gallery", label:'); // footer group link
    expect(read("apps/web/components/learning-footer.tsx")).toContain('href="/gallery"');
    expect(read("apps/web/proxy.ts")).toContain('"/gallery"');
  });
});
