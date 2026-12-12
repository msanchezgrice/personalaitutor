import { expect, test, vi } from "vitest";

vi.mock("next/server", () => import("../../apps/web/node_modules/next/server.js"));
vi.mock("@clerk/nextjs/server", async () => ({
  ...await import("../../apps/web/node_modules/@clerk/nextjs/dist/cjs/server/routeMatcher.js"),
  clerkMiddleware: (handler: unknown) => handler,
}));

import proxy from "@/proxy";
const request = proxy as unknown as (auth: () => Promise<{ userId: null }>, req: { url: string; nextUrl: URL; headers: Headers }) => Promise<Response>;
const makeRequest = (path: string) => ({ url: `https://www.myaiskilltutor.com${path}`, nextUrl: new URL(`https://www.myaiskilltutor.com${path}`), headers: new Headers() });

test("career tools and the actual PDF are accessible without an account", async () => {
  for (const path of ["/tools/career-remapping", "/downloads/career-remapping-workbook.pdf"]) {
    const response = await request(async () => ({ userId: null }), makeRequest(path));
    expect(response.headers.get("location"), path).toBeNull();
    expect(response.status, path).toBe(200);
  }
  const privateResponse = await request(async () => ({ userId: null }), makeRequest("/dashboard"));
  expect(privateResponse.headers.get("location")).toContain("/sign-in");
});

test("career map, Remapped, the launch film and agent files are public", async () => {
  for (const path of [
    "/map",
    "/map/abc123",
    "/remapped",
    "/remapped/qa-tester-to-model-evaluator",
    "/privacy",
    "/terms",
    "/video/the-missing-map-720p.mp4",
    "/video/the-missing-map-v2-720p.mp4",
    "/video/model-lab-three-steps-9x16.mp4",
    "/api/career-map",
    "/api/career-map/abc123/email",
    "/api/voice-models/public/maya-ortiz/maya-voice-v1/run",
    "/llms.txt",
    "/agents.md",
    "/4e7a9c2b8f1d4a6e9b3c5d7f8a0e2b4c.txt",
    "/.well-known/agent-card.json",
  ]) {
    const response = await request(async () => ({ userId: null }), makeRequest(path));
    expect(response.headers.get("location"), path).toBeNull();
    expect(response.status, path).toBe(200);
  }
  for (const path of ["/dashboard/map", "/dashboard/proof", "/dashboard/proof/site"]) {
    const response = await request(async () => ({ userId: null }), makeRequest(path));
    expect(response.headers.get("location"), path).toContain("/sign-in");
  }
  const privateApi = await request(async () => ({ userId: null }), makeRequest("/api/proof/site"));
  expect(privateApi.status).toBe(401);
});

test("role catalog pages, free tools and their public APIs need no account", async () => {
  for (const path of [
    "/roles",
    "/roles/product-manager",
    "/roles.json",
    "/roles.csv",
    "/tools",
    "/tools/job-title-translator",
    "/tools/job-title-translator?title=Teacher",
    "/tools/job-search",
    "/tools/resume-updater",
    "/careers-after",
    "/careers-after/store-manager",
    "/api/tools/resume-updater",
    "/api/mcp",
  ]) {
    const response = await request(async () => ({ userId: null }), makeRequest(path));
    expect(response.headers.get("location"), path).toBeNull();
    expect(response.status, path).toBe(200);
  }
  // Neighbouring private API paths stay private.
  for (const path of ["/api/mcp-admin", "/api/toolsx"]) {
    const response = await request(async () => ({ userId: null }), makeRequest(path));
    expect(response.status, path).toBe(401);
  }
});

test("the privacy policy and terms are public", async () => {
  for (const path of ["/privacy", "/terms"]) {
    const response = await request(async () => ({ userId: null }), makeRequest(path));
    expect(response.headers.get("location"), path).toBeNull();
    expect(response.status, path).toBe(200);
  }
});

test("unknown URLs fall through to the 404 page instead of a sign-in wall", async () => {
  for (const path of ["/this-does-not-exist", "/privacy/anything", "/tools/unknown-tool"]) {
    const response = await request(async () => ({ userId: null }), makeRequest(path));
    expect(response.headers.get("location"), path).toBeNull();
    expect(response.status, path).toBe(200);
  }
});

test("private areas still need a session", async () => {
  for (const path of ["/dashboard", "/dashboard/settings", "/emails/previews", "/emails/daily-update", "/emails/fail-state-alert"]) {
    const response = await request(async () => ({ userId: null }), makeRequest(path));
    expect(response.headers.get("location"), path).toContain("/sign-in");
  }
  for (const path of ["/api/profile", "/api/does-not-exist", "/api/admin/signups"]) {
    const response = await request(async () => ({ userId: null }), makeRequest(path));
    expect(response.status, path).toBe(401);
  }
});

test("a client-supplied x-user-id header never reaches route handlers", async () => {
  const spoofed = { ...makeRequest("/api/career-map"), headers: new Headers({ "x-user-id": "user_victim" }) };
  const response = await request(async () => ({ userId: null }), spoofed);
  expect(response.status).toBe(200);
  expect(response.headers.get("x-middleware-request-x-user-id")).toBeNull();
  const override = response.headers.get("x-middleware-override-headers") ?? "";
  expect(override.split(",")).not.toContain("x-user-id");
});
