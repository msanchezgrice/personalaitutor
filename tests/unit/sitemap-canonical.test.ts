import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, test, vi } from "vitest";

const { profiles, projects, posts } = vi.hoisted(() => ({
  profiles: new Map<string, { id: string; handle: string; published: boolean }>(),
  projects: new Map<string, { slug: string }[]>(),
  posts: new Map<string, { slug: string }[]>(),
}));

vi.mock("@/lib/runtime", () => ({
  runtimeListTalent: async () => [...profiles.values()].map((profile) => ({ handle: profile.handle, name: profile.handle })),
  runtimeFindUserByHandle: async (handle: string) => profiles.get(handle) ?? null,
  runtimeListProjectsByUser: async (id: string) => projects.get(id) ?? [],
}));
vi.mock("@/lib/build-log/store", () => ({
  listPublishedBuildLogPosts: async (id: string) => posts.get(id) ?? [],
}));

import sitemap from "@/app/sitemap";
import { VIGNETTES } from "@/lib/vignettes/catalog";
import { DEMO_PROOF_SITE_HANDLE, EXAMPLE_PROFILE_HANDLES } from "@/components/proof/example-profile";
import { learnerSiteCanonical, mainSiteSitemapListsLearner } from "@/lib/learner-site-canonical";
import { learnerSiteRobotsTxt, learnerSiteSitemapUrls, learnerSiteSitemapXml } from "@/lib/learner-site-sitemap";

const read = (file: string) => readFileSync(path.resolve(process.cwd(), file), "utf8");
const domain = "myaiskilltutor.app";

beforeEach(() => {
  profiles.clear();
  projects.clear();
  posts.clear();
  profiles.set("jordan-lee", { id: "p1", handle: "jordan-lee", published: true });
  profiles.set("drafty-learner", { id: "p2", handle: "drafty-learner", published: false });
  projects.set("p1", [{ slug: "eval-set" }]);
  posts.set("p1", [{ slug: "first-post" }]);
});

describe("www sitemap lists only pages whose canonical is on www", () => {
  test("/u/demo and the example profiles are listed; no /map/ URLs", async () => {
    const urls = (await sitemap()).map((entry) => new URL(entry.url).pathname);
    expect(urls).toContain(`/u/${DEMO_PROOF_SITE_HANDLE}`);
    expect(urls).toContain("/u/demo");
    expect(EXAMPLE_PROFILE_HANDLES.length).toBeGreaterThan(0);
    for (const handle of EXAMPLE_PROFILE_HANDLES) expect(urls, handle).toContain(`/u/${handle}`);
    expect(urls.some((url) => url.startsWith("/map/"))).toBe(false);
    expect(urls).toContain("/vignettes");
    for (const vignette of VIGNETTES) expect(urls).toContain(`/vignettes/${vignette.slug}`);
    // The badge lookup page only holds sample badges; it stays out.
    expect(urls).not.toContain("/verify");
    expect(new Set(urls).size).toBe(urls.length);
  });

  test("a published learner whose canonical is their .app address is not listed, nor their projects", async () => {
    expect(learnerSiteCanonical({ handle: "jordan-lee", isPublic: true }, domain)).toBe("https://jordan-lee.myaiskilltutor.app");
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls.some((url) => url.includes("/u/jordan-lee"))).toBe(false);
    expect(urls.some((url) => url.includes("/u/drafty-learner"))).toBe(false);
    expect(urls.every((url) => url.startsWith("https://www.myaiskilltutor.com") || !url.includes("myaiskilltutor.app"))).toBe(true);
  });

  test("the sitemap rule is the canonical rule", () => {
    expect(mainSiteSitemapListsLearner({ handle: "jordan-lee", published: true }, domain)).toBe(false);
    expect(mainSiteSitemapListsLearner({ handle: "jordan-lee", published: false }, domain)).toBe(false);
    expect(mainSiteSitemapListsLearner({ handle: "e2e-flow-user", published: true }, domain)).toBe(false);
    expect(mainSiteSitemapListsLearner({ handle: "jane--smith", published: true }, domain)).toBe(true);
    expect(read("apps/web/app/sitemap.ts")).toContain("mainSiteSitemapListsLearner(");
    expect(read("apps/web/lib/learner-site-canonical.ts")).toMatch(/mainSiteSitemapListsLearner[\s\S]*learnerSiteCanonical\(/);
  });
});

describe("a learner's own host serves its own robots.txt and sitemap.xml", () => {
  test("the sitemap lists only that learner's public pages on that host", async () => {
    expect(await learnerSiteSitemapUrls("jordan-lee", domain)).toEqual([
      "https://jordan-lee.myaiskilltutor.app",
      "https://jordan-lee.myaiskilltutor.app/projects/eval-set",
      "https://jordan-lee.myaiskilltutor.app/log/first-post",
    ]);
    expect(await learnerSiteSitemapUrls("drafty-learner", domain)).toBeNull();
    expect(await learnerSiteSitemapUrls("nobody-here", domain)).toBeNull();
  });

  test("XML and robots.txt", () => {
    const xml = learnerSiteSitemapXml(["https://jordan-lee.myaiskilltutor.app", "https://jordan-lee.myaiskilltutor.app/log/a&b"]);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).toContain("<loc>https://jordan-lee.myaiskilltutor.app</loc>");
    expect(xml).toContain("/log/a&amp;b</loc>");
    expect(learnerSiteRobotsTxt("jordan-lee", true, domain)).toContain("Sitemap: https://jordan-lee.myaiskilltutor.app/sitemap.xml");
    expect(learnerSiteRobotsTxt("jordan-lee", false, domain)).not.toContain("Sitemap:");
  });

  test("the route handlers only answer on the learner's own host", () => {
    for (const file of ["apps/web/app/u/[handle]/sitemap.xml/route.ts", "apps/web/app/u/[handle]/robots.txt/route.ts"]) {
      const source = read(file);
      expect(source, file).toContain("LEARNER_SITE_HEADER");
      expect(source, file).toContain("status: 404");
    }
  });
});
