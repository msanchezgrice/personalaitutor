import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/lib/runtime", () => ({
  runtimeListTalent: async () => [
    { handle: "e2e-flow-user", name: "E2E User" },
    { handle: "test-user-0001", name: "Test User" },
    { handle: "quiz-user", name: "Quiz User" },
    { handle: "jane-smith", name: "Jane Smith" },
  ],
  runtimeFindUserByHandle: async (handle: string) => ({
    id: `id_${handle}`,
    handle,
    published: true,
  }),
  runtimeListProjectsByUser: async (id: string) => [{ slug: `${id}-project` }],
}));

vi.mock("@/app/u/public-profile-utils", () => ({
  EXAMPLE_PROFILE_HANDLE: "alex-chen-ai",
  exampleProjects: () => [],
}));

import sitemap from "@/app/sitemap";
import { isSyntheticOrQaHandle } from "@/lib/handle-hygiene";
import { buildBreadcrumbLd, buildWebApplicationLd, toSafeJsonLd } from "@/lib/seo-schema";

describe("handle hygiene & sitemap QA filtering", () => {
  test("detects synthetic QA handles while leaving real handles alone", () => {
    expect(isSyntheticOrQaHandle("e2e-flow-user")).toBe(true);
    expect(isSyntheticOrQaHandle("test-user-0001")).toBe(true);
    expect(isSyntheticOrQaHandle("quiz-user")).toBe(true);
    expect(isSyntheticOrQaHandle("qa-smoke-run")).toBe(true);
    expect(isSyntheticOrQaHandle("playwright-check")).toBe(true);

    expect(isSyntheticOrQaHandle("maya-ortiz")).toBe(false);
    expect(isSyntheticOrQaHandle("alex-chen-ai")).toBe(false);
    expect(isSyntheticOrQaHandle("jane-smith")).toBe(false);
    expect(isSyntheticOrQaHandle("qa-tester-turned-eval")).toBe(false);
  });

  test("excludes synthetic QA handles and their project URLs from sitemap.xml", async () => {
    const urls = (await sitemap()).map((entry) => new URL(entry.url).pathname);
    expect(urls).not.toContain("/u/e2e-flow-user");
    expect(urls).not.toContain("/u/e2e-flow-user/projects/id_e2e-flow-user-project");
    expect(urls).not.toContain("/u/test-user-0001");
    expect(urls).not.toContain("/u/quiz-user");
    expect(urls).toContain("/u/jane-smith");
    expect(urls).toContain("/u/jane-smith/projects/id_jane-smith-project");
  });
});

describe("structured data & public route SEO hardening", () => {
  test("JSON-LD builders escape closing tags and emit valid WebApplication & BreadcrumbList payloads", () => {
    const appLd = buildWebApplicationLd({
      name: "Career Map",
      description: "Free map <script>",
      path: "/map",
      featureList: ["Map"],
    });
    const crumbsLd = buildBreadcrumbLd([
      { name: "Home", path: "/" },
      { name: "Career Map", path: "/map" },
    ]);
    const raw = toSafeJsonLd(appLd);
    expect(raw).not.toContain("<script>");
    expect(raw).toContain("\\u003cscript>");
    expect(crumbsLd.itemListElement).toHaveLength(2);
    expect(crumbsLd.itemListElement[0]?.position).toBe(1);
    expect(crumbsLd.itemListElement[1]?.position).toBe(2);
  });

  test("conversion and employer routes include JSON-LD scripts", () => {
    for (const file of [
      "apps/web/app/map/page.tsx",
      "apps/web/app/assessment/page.tsx",
      "apps/web/app/tools/career-remapping/page.tsx",
      "apps/web/app/employers/page.tsx",
      "apps/web/app/employers/talent/page.tsx",
    ]) {
      const source = readFileSync(path.resolve(process.cwd(), file), "utf8");
      expect(source, file).toContain('type="application/ld+json"');
    }
  });
});
