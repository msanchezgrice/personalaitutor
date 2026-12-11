import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { describe, expect, test, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";

vi.stubGlobal("React", React);
vi.mock("@/lib/auth", () => ({ getAuthSeed: vi.fn(async () => null) }));
vi.mock("../../apps/web/node_modules/next/navigation.js", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));

import { applyTitleCountOverlay, careerCatalogTotals, clearTitleCountOverlay, CAREER_ROLE_FAMILIES, isOfferable, postedTitles } from "@aitutor/shared";

const root = path.resolve(__dirname, "../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

async function renderMap() {
  const { default: Page } = await import("../../apps/web/app/map/page");
  const element = await Page({ searchParams: Promise.resolve({}) });
  return renderToStaticMarkup(createElement(() => element));
}

/**
 * 2026-12-11: /map called its results "4 AI-era roles" (most are posted titles
 * with no AI in them) and said "137 job titles" for 137 job families.
 */
describe("/map names its results and its numbers correctly", () => {
  test("results are job titles employers post, not AI-era roles", async () => {
    const body = text(await renderMap());
    expect(body).not.toMatch(/AI-era role/i);
    expect(body).toContain("4 job titles employers post");
    expect(body).toContain("4 matched job titles");
    const { metadata } = await import("../../apps/web/app/map/page");
    expect(String(metadata.description)).not.toMatch(/AI-era role/i);
    expect(String(metadata.description)).toContain("4 job titles employers post");
  });

  test("totals come from the catalog when the page renders, each number named for what it counts", async () => {
    const offerable = CAREER_ROLE_FAMILIES.filter(isOfferable);
    const totals = careerCatalogTotals();
    expect(totals.families).toBe(offerable.length);
    expect(totals.fields).toBe(new Set(offerable.map((family) => family.field)).size);
    expect(totals.postedTitles).toBe(new Set(offerable.flatMap((family) => postedTitles(family).map((entry) => entry.title.toLowerCase()))).size);
    expect(totals.postedTitles).toBeGreaterThan(totals.families);
    const body = text(await renderMap());
    expect(body).toContain(`${totals.families} job families`);
    expect(body).toContain(`${totals.postedTitles} posted job titles`);
    expect(body).toContain(`${totals.fields} fields`);
    expect(body).not.toContain(`${totals.families} job titles`);

    // A fresher count pushing a posted title under the floor changes the rendered total.
    const someTitle = offerable.flatMap((family) => postedTitles(family).filter((entry) => !entry.isHeadline))[0]!;
    applyTitleCountOverlay([{ title: someTitle.title, count: 1, checkedAt: "2026-12-11" }]);
    try {
      expect(careerCatalogTotals().postedTitles).toBe(totals.postedTitles - 1);
      expect(text(await renderMap())).toContain(`${totals.postedTitles - 1} posted job titles`);
    } finally {
      clearTitleCountOverlay();
    }
  });

  test("static files: catalog numbers equal the catalog's totals; no map result is called an AI-era job", () => {
    const totals = careerCatalogTotals();
    const statics = ["apps/web/public/llms.txt", "apps/web/public/agents.md", "apps/web/public/.well-known/agent-card.json", "apps/web/public/.well-known/ai-agent.json"];
    for (const file of statics) {
      const content = read(file);
      for (const match of content.matchAll(/(\d[\d,]*) (?:job )?families/g)) expect(Number(match[1]!.replace(/,/g, "")), `${file}: ${match[0]}`).toBe(totals.families);
      for (const match of content.matchAll(/(\d[\d,]*) (?:posted )?job titles/g)) expect(Number(match[1]!.replace(/,/g, "")), `${file}: ${match[0]}`).toBe(totals.postedTitles);
      for (const match of content.matchAll(/(\d[\d,]*) fields/g)) expect(Number(match[1]!.replace(/,/g, "")), `${file}: ${match[0]}`).toBe(totals.fields);
    }
    const card = JSON.parse(read("apps/web/public/.well-known/agent-card.json")) as { skills: Array<{ name: string; description: string }> };
    for (const skill of card.skills.filter((entry) => /Career Map|Remapped/i.test(entry.name))) expect(skill.description, skill.name).not.toMatch(/AI-era (job )?title|two alternates/i);
    expect(read("apps/web/public/agents.md")).not.toMatch(/AI-era title/);
    expect(read("apps/web/components/career-map/input-helpers.ts")).not.toMatch(/Mapping \$\{CAREER_MAP_ROLE_COUNT\} posted job titles/);
  });

  test("no unmeasured generation time on the pages that state one", () => {
    // One live measurement (20 s, 2026-12-10) is not enough for "10 to 30 seconds" or "under a minute".
    for (const file of [
      "apps/web/components/landing/landing-content.ts",
      "apps/web/lib/ad-landings.ts",
      "apps/web/components/ad-landing/ad-landing-template.tsx",
      "apps/web/components/career-map/career-map-result.tsx",
      "apps/web/components/career-map/input-helpers.ts",
      "apps/web/app/remapped/[slug]/page.tsx",
      "apps/web/public/llms.txt",
      "apps/web/public/agents.md",
    ]) {
      expect(read(file), file).not.toMatch(/10 to 30 seconds|under a minute|about a minute/i);
    }
  });
});
