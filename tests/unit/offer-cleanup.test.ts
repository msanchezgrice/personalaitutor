import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { CAREER_SWITCH_90D_PLAN, resolveBillingGatePlanParam } from "@/lib/billing";

const root = process.cwd();

function read(relative: string): string {
  return readFileSync(path.resolve(root, relative), "utf8");
}

function listFiles(relative: string, exts: string[]): string[] {
  const dir = path.resolve(root, relative);
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".next") continue;
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...listFiles(path.relative(root, full), exts));
    } else if (exts.some((ext) => entry.endsWith(ext))) {
      out.push(path.relative(root, full));
    }
  }
  return out;
}

// Files a visitor, learner or agent can read (pages, components, emails, agent docs, the ad sheet).
const AGENT_AND_DOC_FILES = [
  "AGENTS.md",
  "apps/web/public/llms.txt",
  "apps/web/public/agents.md",
  "apps/web/public/.well-known/agent-card.json",
  "apps/web/public/.well-known/ai-agent.json",
  "docs/ads/2026-12b-meta-ads.md",
];

describe("offer cleanup: the $299/year plan is retired", () => {
  test("an old ?plan=year link on the dashboard falls back to the default offer", () => {
    expect(resolveBillingGatePlanParam("year")).toBe(CAREER_SWITCH_90D_PLAN);
    expect(resolveBillingGatePlanParam("month")).toBe("month");
    expect(resolveBillingGatePlanParam("career_switch_90d")).toBe(CAREER_SWITCH_90D_PLAN);
    expect(resolveBillingGatePlanParam(null)).toBe(CAREER_SWITCH_90D_PLAN);
    // Aliases used in links and ads.
    expect(resolveBillingGatePlanParam("monthly")).toBe("month");
    expect(resolveBillingGatePlanParam("pass_90d")).toBe(CAREER_SWITCH_90D_PLAN);
    expect(read("apps/web/app/dashboard/page.tsx")).not.toContain('"year"');
  });

  test.each(AGENT_AND_DOC_FILES)("%s does not offer the annual plan", (file) => {
    const body = read(file);
    expect(body).not.toMatch(/\$299|299\/y|\/year|per year|annual plan.{0,20}offered at checkout/i);
  });

  test("no page or component offers $299/year", () => {
    const files = [
      ...listFiles("apps/web/app", [".ts", ".tsx"]),
      ...listFiles("apps/web/components", [".ts", ".tsx"]),
    ].filter((file) => !file.endsWith(path.join("components", "legal", "terms-content.ts")));
    const offenders = files.filter((file) => /\$299|299\/yr|Prefer annual/.test(read(file)));
    expect(offenders).toEqual([]);
  });
});

describe('offer cleanup: "Career Builder" is retired from everything people and agents read', () => {
  test("no page, component, lib, shared package, public file, agent doc or ad sheet says Career Builder", () => {
    const files = [
      ...listFiles("apps/web/app", [".ts", ".tsx"]),
      ...listFiles("apps/web/components", [".ts", ".tsx"]),
      ...listFiles("apps/web/lib", [".ts", ".tsx"]),
      ...listFiles("apps/web/public", [".txt", ".md", ".json", ".html"]),
      ...listFiles("packages/shared/src", [".ts"]),
      ...listFiles("apps/worker/src", [".ts"]),
      ...AGENT_AND_DOC_FILES,
    ];
    const offenders = files.filter((file) => /Career Builder/.test(read(file)));
    expect(offenders).toEqual([]);
  });
});
