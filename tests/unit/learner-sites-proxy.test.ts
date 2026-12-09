import { describe, expect, test, vi } from "vitest";

/** Runs proxy.ts against learner-subdomain requests (same harness as career-public-routes.test.ts). */

vi.mock("next/server", () => import("../../apps/web/node_modules/next/server.js"));
vi.mock("@clerk/nextjs/server", async () => ({
  ...await import("../../apps/web/node_modules/@clerk/nextjs/dist/cjs/server/routeMatcher.js"),
  clerkMiddleware: (handler: unknown) => handler,
}));

import proxy from "@/proxy";

type Auth = () => Promise<{ userId: string | null }>;
const run = proxy as unknown as (auth: Auth, req: { url: string; nextUrl: URL; headers: Headers }) => Promise<Response>;

function makeRequest(url: string, headers: Record<string, string> = {}) {
  const parsed = new URL(url);
  return { url, nextUrl: parsed, headers: new Headers({ host: parsed.host, ...headers }) };
}

const signedIn: Auth = async () => ({ userId: "user_123" });

describe("learner subdomain requests", () => {
  test("/ is served from /u/{handle}, with no user id and the marker header", async () => {
    const response = await run(signedIn, makeRequest("https://jordan-lee.myaiskilltutor.app/", { "x-user-id": "forged" }));
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-rewrite")).toBe("https://jordan-lee.myaiskilltutor.app/u/jordan-lee");
    expect(response.headers.get("x-middleware-request-x-user-id")).toBeNull();
    expect(response.headers.get("x-middleware-request-x-learner-site")).toBe("jordan-lee");
    expect(response.headers.get("x-middleware-request-x-pathname")).toBe("/u/jordan-lee");
  });

  test("project and build log pages map to the /u/{handle} sub-pages", async () => {
    const project = await run(signedIn, makeRequest("https://jordan-lee.myaiskilltutor.app/projects/eval-set"));
    expect(project.headers.get("x-middleware-rewrite")).toBe("https://jordan-lee.myaiskilltutor.app/u/jordan-lee/projects/eval-set");
    const post = await run(signedIn, makeRequest("https://jordan-lee.myaiskilltutor.app/log/first-post?ref=x"));
    expect(post.headers.get("x-middleware-rewrite")).toBe("https://jordan-lee.myaiskilltutor.app/u/jordan-lee/log/first-post?ref=x");
  });

  test("dashboard, sign-in and private API routes redirect to the main site", async () => {
    for (const path of ["/dashboard", "/dashboard/proof/site", "/sign-in?redirect_url=/dashboard/", "/api/proof/site", "/map"]) {
      const response = await run(signedIn, makeRequest(`https://jordan-lee.myaiskilltutor.app${path}`));
      expect(response.status, path).toBe(307);
      const location = new URL(response.headers.get("location") ?? "");
      expect(location.host, path).not.toContain("myaiskilltutor.app");
      expect(`${location.pathname}${location.search}`, path).toBe(path);
    }
  });

  test("/u/{handle} links stay on the subdomain", async () => {
    const response = await run(signedIn, makeRequest("https://jordan-lee.myaiskilltutor.app/u/jordan-lee/log/first-post"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://jordan-lee.myaiskilltutor.app/log/first-post");
  });

  test("the public endpoints the page calls pass through untouched", async () => {
    const response = await run(signedIn, makeRequest("https://jordan-lee.myaiskilltutor.app/api/voice-models/public/jordan-lee/v1/run"));
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    expect(response.headers.get("x-middleware-request-x-user-id")).toBeNull();
  });

  test("a label that cannot be a handle is a 404", async () => {
    const response = await run(signedIn, makeRequest("https://a.b.myaiskilltutor.app/"));
    expect(response.headers.get("x-middleware-rewrite")).toBe("https://a.b.myaiskilltutor.app/_learner-site-not-found");
  });

  test("www and the apex are left alone (Vercel redirects them)", async () => {
    for (const url of ["https://www.myaiskilltutor.app/", "https://myaiskilltutor.app/"]) {
      const response = await run(async () => ({ userId: null }), makeRequest(url));
      expect(response.headers.get("x-middleware-rewrite"), url).toBeNull();
      expect(response.headers.get("x-middleware-request-x-learner-site"), url).toBeNull();
    }
  });

  test("the main site drops a forged marker header and keeps its 404 fall-through", async () => {
    const response = await run(async () => ({ userId: null }), makeRequest("https://www.myaiskilltutor.com/this-does-not-exist", { "x-learner-site": "jordan-lee" }));
    expect(response.headers.get("location")).toBeNull();
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-request-x-learner-site")).toBeNull();
    const gallery = await run(async () => ({ userId: null }), makeRequest("https://www.myaiskilltutor.com/gallery"));
    expect(gallery.headers.get("location")).toBeNull();
    expect(gallery.status).toBe(200);
  });
});
