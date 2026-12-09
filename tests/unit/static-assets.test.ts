import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";

/**
 * /styles.css (render-blocking) and /gemini-runtime.js are served from /public
 * with max-age=0, so every page load revalidated them. They are now requested
 * with the build's commit as ?v=, and only those versioned URLs get a long
 * immutable cache.
 */

async function loadVersionedAsset() {
  vi.resetModules();
  return (await import("../../apps/web/lib/static-assets")).versionedAsset;
}

describe("versioned /public assets", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("adds the build version as ?v= when one is set", async () => {
    vi.stubEnv("NEXT_PUBLIC_STATIC_ASSET_VERSION", "9993fa518122");
    const versionedAsset = await loadVersionedAsset();
    expect(versionedAsset("/styles.css")).toBe("/styles.css?v=9993fa518122");
    expect(versionedAsset("/gemini-runtime.js")).toBe("/gemini-runtime.js?v=9993fa518122");
  });

  test("keeps the plain path without a version (local dev)", async () => {
    vi.stubEnv("NEXT_PUBLIC_STATIC_ASSET_VERSION", "");
    const versionedAsset = await loadVersionedAsset();
    expect(versionedAsset("/styles.css")).toBe("/styles.css");
  });

  test("only ?v= requests get the long cache, and every reference is versioned", () => {
    const config = readFileSync(path.resolve(process.cwd(), "apps/web/next.config.ts"), "utf8");
    expect(config).toContain('["/styles.css", "/gemini-runtime.js"].map((source) => ({');
    expect(config).toContain('has: [{ type: "query" as const, key: "v" }]');
    expect(config).toContain("public, max-age=31536000, immutable");
    expect(config).toContain("NEXT_PUBLIC_STATIC_ASSET_VERSION: staticAssetVersion");

    const layout = readFileSync(path.resolve(process.cwd(), "apps/web/app/layout.tsx"), "utf8");
    expect(layout).toContain('href={versionedAsset("/styles.css")}');
    expect(layout).not.toContain('href="/styles.css"');
    for (const file of ["apps/web/components/dashboard-runtime-shell.tsx", "apps/web/components/gemini-static-page.tsx"]) {
      const source = readFileSync(path.resolve(process.cwd(), file), "utf8");
      expect(source, file).toContain('src={versionedAsset("/gemini-runtime.js")}');
      expect(source, file).not.toContain('src="/gemini-runtime.js"');
    }
  });
});
