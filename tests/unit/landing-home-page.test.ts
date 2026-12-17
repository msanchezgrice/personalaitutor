import * as React from "react";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import type { RemappedRoute } from "@aitutor/shared";

const { mockGetAuthSeed, mockListRemappedRoutes } = vi.hoisted(() => ({
  mockGetAuthSeed: vi.fn(),
  mockListRemappedRoutes: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ getAuthSeed: mockGetAuthSeed }));
vi.mock("@/lib/remapped/routes", () => ({ listRemappedRoutes: mockListRemappedRoutes }));

import HomePage, { metadata } from "@/app/page";
import { landingGuides, landingRemappedRoutes } from "@/components/landing/landing-data";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { readFileSync } from "node:fs";

vi.stubGlobal("React", React);

function route(slug: string, fromTitle: string, toTitleId: string): RemappedRoute {
  return {
    slug,
    publishAt: "2026-11-23",
    fromTitle,
    fromField: "Game Studio",
    toTitleId,
    intro: "Intro.",
    translations: [],
    gaps: [],
    firstProject: { title: "Project", steps: [] },
    watchOuts: [],
  };
}

function jsonLdBlocks(html: string) {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) => JSON.parse(match[1]));
}

afterEach(() => {
  mockGetAuthSeed.mockReset();
  mockListRemappedRoutes.mockReset();
});

describe("home page", () => {
  // The studio is now a generated, public shell. Authentication is resolved in
  // the browser after load. Build exactly the assets Next serves from apps/web.
  const web = join(process.cwd(), "apps/web");
  beforeAll(() => {
    execFileSync(process.execPath, ["prototypes/career-search/assets.cjs"]);
  });
  function home() {
    const cwd = vi.spyOn(process, "cwd").mockReturnValue(web);
    try {
      return renderToStaticMarkup(HomePage());
    } finally {
      cwd.mockRestore();
    }
  }

  test("metadata describes job comparison and application drafting", () => {
    expect(metadata.title).toBe("Find your next job and get ready for it | My AI Skill Tutor");
    expect(metadata.description).toContain("experience and pay goals");
    expect(metadata.description).toContain("résumé and cover letter");
    expect(metadata.alternates?.canonical).toBe("/");
    expect(metadata.openGraph?.title).toBe(metadata.title);
  });

  test("emits organization and website data with no stale FAQ markup", () => {
    const blocks = jsonLdBlocks(home());
    expect(blocks.map((block) => block["@type"])).toEqual(["Organization", "WebSite"]);
    expect(blocks[0].name).toBe(blocks[1].name);
    expect(blocks[0].url).toBe(blocks[1].url);
  });

  test("the free map remains reachable without a session", () => {
    mockGetAuthSeed.mockRejectedValue(new Error("CLERK_DOWN"));
    const html = home();
    expect(html).toContain('data-do="intro"');
    expect(html).toContain('data-step="landing"');
    expect(html).toContain("Free career map");
    expect(html).toContain("ph-no-capture");
  });

  test("the shared shell contains no private details and loads the map and account controls", () => {
    mockGetAuthSeed.mockResolvedValue({ userId: "user_123", name: "Test" });
    const html = home();
    expect(html).not.toContain("user_123");
    expect(html).toContain("/career-studio/studio.css");
    const bundle = readFileSync(join(web, "public/career-studio/studio.js"), "utf8");
    expect(bundle).toContain("My applications");
    expect(bundle).toContain("Sign in");
    expect(bundle).toContain("marketReference");
    expect(bundle).toContain("bridgejob");
  });

  test("Remapped routes show posted titles, skip unknown and retired ids and stop at five", () => {
    mockListRemappedRoutes.mockReturnValue([
      route("qa-tester-to-ai-trainer", "QA Tester", "ai-trainer"),
      route("unknown", "Mystery", "not-a-title"),
      route("old", "Old", "model-evaluator"),
      route("marketing-manager-to-go-to-market-engineer", "Marketing Manager", "gtm-engineer"),
      route("a", "A", "ai-trainer"),
      route("b", "B", "ai-trainer"),
      route("c", "C", "ai-trainer"),
      route("d", "D", "ai-trainer"),
    ]);
    const now = new Date("2026-11-25T12:00:00Z");
    const routes = landingRemappedRoutes(now);
    expect(mockListRemappedRoutes).toHaveBeenCalledWith(now);
    expect(routes).toHaveLength(5);
    expect(routes[0]).toEqual({ slug: "qa-tester-to-ai-trainer", fromTitle: "QA Tester", toTitle: "AI Trainer" });
    expect(routes[1]).toEqual({ slug: "marketing-manager-to-go-to-market-engineer", fromTitle: "Marketing Manager", toTitle: "Go-to-Market Engineer" });
    expect(routes.some((entry) => entry.slug === "unknown" || entry.slug === "old")).toBe(false);
  });

  test("guides are the three career-change guides and never mention forbidden claims", () => {
    const guides = landingGuides();
    expect(guides.map((guide) => guide.slug)).toEqual(["career-mapping-transferable-skills", "my-job-is-disappearing", "ai-skills-for-resume"]);
    for (const guide of guides) {
      const copy = `${guide.title} ${guide.description}`.toLowerCase();
      expect(copy).not.toContain("public proof");
      expect(copy).not.toContain("cryptographic");
    }
  });
});
