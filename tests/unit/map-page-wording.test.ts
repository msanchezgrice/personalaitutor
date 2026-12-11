import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { describe, expect, test, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";

vi.stubGlobal("React", React);
vi.mock("@/lib/auth", () => ({ getAuthSeed: vi.fn(async () => null) }));
vi.mock("../../apps/web/node_modules/next/navigation.js", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));

import { applyTitleCountOverlay, careerCatalogTotals, CAREER_MAP_TYPICAL_TIME, clearTitleCountOverlay, CAREER_ROLE_FAMILIES, isOfferable, postedTitles } from "@aitutor/shared";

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

  test("map timing: one shared, typical-not-guaranteed phrase; no other time wording on the pages that state one", () => {
    expect(CAREER_MAP_TYPICAL_TIME).toBe("usually 10 to 30 seconds");
    // Page sources may not spell out a time themselves; they use the constant.
    const timeWords = /\b\d+\s*(?:to|-|–)?\s*\d*\s*(?:seconds?|secs?|minutes?|mins?)\b|under a minute|about a minute|in a minute|\bin seconds\b/i;
    for (const file of [
      "apps/web/components/landing/landing-content.ts",
      "apps/web/lib/ad-landings.ts",
      "apps/web/components/ad-landing/ad-landing-template.tsx",
      "apps/web/app/remapped/[slug]/page.tsx",
    ]) {
      const source = read(file);
      expect(source, file).not.toMatch(timeWords);
      expect(source, file).toContain("CAREER_MAP_TYPICAL_TIME");
    }
    // Static files cannot import: they must carry the constant's exact phrase and nothing looser.
    for (const file of ["apps/web/public/llms.txt", "apps/web/public/agents.md"]) {
      const content = read(file);
      expect(content, file).toContain(CAREER_MAP_TYPICAL_TIME);
      expect(content.split(CAREER_MAP_TYPICAL_TIME).join(""), file).not.toMatch(/\b\d+\s*(?:to|-|–)\s*\d+\s*seconds?\b|under a minute|about a minute/i);
    }
    // Error states describe one specific run: no typical-time promise there.
    for (const file of ["apps/web/components/career-map/career-map-result.tsx", "apps/web/components/career-map/input-helpers.ts"]) {
      expect(read(file), file).not.toMatch(/10 to 30 seconds|CAREER_MAP_TYPICAL_TIME|under a minute/);
    }
  });

  test("the pages render the timing phrase", async () => {
    const { AD_LANDINGS } = await import("@/lib/ad-landings");
    const mapLandings = AD_LANDINGS.filter((landing) => ["map-route-store-ops", "map-route-csr-csm", "count-ops-manager"].includes(landing.id));
    expect(mapLandings).toHaveLength(3);
    for (const landing of mapLandings) expect(landing.subhead, landing.id).toContain("Usually 10 to 30 seconds.");
    const { LANDING_HERO } = await import("@/components/landing/landing-content");
    expect(JSON.stringify(LANDING_HERO)).toContain("Usually 10 to 30 seconds.");
    const { LANDING_FINAL } = await import("@/components/landing/landing-content");
    expect(LANDING_FINAL.body).toContain("Usually 10 to 30 seconds, and it costs nothing.");
  });
});
