import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { flushEnrichmentTasksForTests, runAfterResponse } from "../../apps/web/lib/enrichment/after-response";

/**
 * Enrichment data is admin-only. These checks keep it from leaking into a
 * non-admin API response, a public page, an analytics event or an ad call by
 * accident: outside the admin surfaces, code may only import the two
 * void-returning triggers.
 */

const WEB = path.resolve(__dirname, "../../apps/web");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next") continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|js|mjs)$/.test(name)) out.push(full);
  }
  return out;
}

const rel = (file: string) => path.relative(WEB, file).split(path.sep).join("/");

const ADMIN_ALLOWED = [
  /^app\/dashboard\/admin\//,
  /^app\/api\/admin\//,
  /^lib\/enrichment\//,
  /^lib\/admin-api\.ts$/,
  /^components\/admin-enrichment-[a-z-]+\.tsx$/,
];

const files = ["app", "components", "lib", "proxy.ts"].flatMap((entry) => {
  const full = path.join(WEB, entry);
  return statSync(full).isDirectory() ? walk(full) : [full];
});

describe("contact enrichment stays admin-only", () => {
  test("non-admin code imports only the void triggers from lib/enrichment", () => {
    const offenders: string[] = [];
    const importers: string[] = [];
    for (const file of files) {
      const name = rel(file);
      if (ADMIN_ALLOWED.some((re) => re.test(name))) continue;
      const source = readFileSync(file, "utf8");
      const imports = [...source.matchAll(/import\s+([^;]*?)\s+from\s+["']([^"']+)["']/gs)];
      for (const [, what, from] of imports) {
        if (/enrichment|admin-enrichment|admin-api/.test(from)) {
          importers.push(name);
          const names = what.replace(/[{}\s]/g, "").split(",").filter(Boolean);
          const ok =
            from === "@/lib/enrichment/triggers" &&
            names.every((n) => n === "triggerCareerMapEnrichment" || n === "triggerSignupEnrichment");
          if (!ok) offenders.push(`${name}: ${what.trim()} from ${from}`);
        }
      }
    }
    expect(offenders).toEqual([]);
    expect(importers.sort()).toEqual(["app/api/career-map/[token]/email/route.ts", "lib/runtime.ts"]);
  });

  test("the triggers return void", () => {
    const source = readFileSync(path.join(WEB, "lib/enrichment/triggers.ts"), "utf8");
    const exported = [...source.matchAll(/export (?:async )?function (\w+)\([^)]*\)[^{]*\{/g)].filter(
      ([, name]) => !name.endsWith("ForTests"),
    );
    expect(exported.map(([, name]) => name).sort()).toEqual(["triggerCareerMapEnrichment", "triggerSignupEnrichment"]);
    for (const [signature] of exported) expect(signature).toMatch(/\): void \{$/);
  });

  test("analytics, ad and email modules never touch enrichment", () => {
    for (const name of ["lib/analytics.ts", "lib/posthog-server.ts", "lib/ad-conversions.ts", "lib/funnel-events-server.ts", "lib/billing-conversion-relay.ts", "lib/career-map/email.ts"]) {
      const full = path.join(WEB, name);
      let source = "";
      try {
        source = readFileSync(full, "utf8");
      } catch {
        continue;
      }
      expect(source, name).not.toMatch(/enrichment|enformion/i);
    }
  });

  test("the only Enformion endpoint in the codebase is PersonSearch", () => {
    const hits: string[] = [];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/galaxy-search-type["']?\s*:\s*["']([^"']+)["']/g)) hits.push(match[1]);
      for (const match of source.matchAll(/ENFORMION_[A-Z_]*PATH\s*=\s*["']([^"']+)["']/g)) hits.push(match[1]);
    }
    expect(hits.sort()).toEqual(["/PersonSearch", "Person"]);
  });

  test("runAfterResponse runs detached (and never throws) outside a request scope", async () => {
    let ran = false;
    runAfterResponse(async () => {
      ran = true;
    });
    runAfterResponse(async () => {
      throw new Error("boom");
    });
    await flushEnrichmentTasksForTests();
    expect(ran).toBe(true);
  });
});
