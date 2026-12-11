import * as React from "react";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { describe, expect, test, vi } from "vitest";
import { getFamily } from "@aitutor/shared";

vi.stubGlobal("React", React);
vi.mock("@/lib/analytics", () => ({ captureAnalyticsEvent: vi.fn() }));

import { AD_2026_12B_IDS, ad2026_12bElement } from "@/lib/ad-creatives-2026-12b";
import { AD_LANDINGS } from "@/lib/ad-landings";
import { RolePageBody } from "@/components/roles/role-page-view";
import { buildRolePageView } from "@/lib/career-catalog/pages";
import CareersAfterIndexPage, { metadata as careersAfterIndexMetadata } from "@/app/careers-after/page";
import CareersAfterOriginPage, { generateMetadata as careersAfterMetadata } from "@/app/careers-after/[origin]/page";

/**
 * The catalog's sourceBackgrounds are an editorial list written when the
 * catalog was built, not measured from postings or career histories. Until a
 * posting check exists, nothing user-facing may say or imply that people
 * measurably move from one job to another, or that a background is "common".
 * Saying what the catalog is (titles employers post, a listed background) is fine.
 */
const IMPLIED_MOVES = /often move|moves? into|moved into|people move into|common route|common background|commonly (?:come|hold|move)|usual background|typical (?:path|route)|most (?:people|often) (?:move|go|switch)/i;

/**
 * Allowed on purpose, each with its reason. Paths are relative to the repo root.
 * - Family data (packages/shared/src/career-catalog/families/*.ts) is not scanned:
 *   the owner keeps data files as they are; its honestObstacleNote lines are
 *   reported separately (e.g. it-data.ts "many people move into this title").
 */
const ALLOWED: Array<{ file: string; text: string; why: string }> = [];

const root = path.resolve(__dirname, "../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(path.join(root, dir))) {
    const rel = `${dir}/${name}`;
    if (name === "node_modules" || name.startsWith(".")) continue;
    if (statSync(path.join(root, rel)).isDirectory()) out.push(...walk(rel));
    else if (/\.(tsx?|txt|md|json)$/.test(name)) out.push(rel);
  }
  return out;
}

const text = (html: string) => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

describe("no copy implies measured career moves or 'common' backgrounds", () => {
  test("user-facing sources: pages, components, copy libraries, MCP descriptions, ads, llms.txt, agents.md", () => {
    const files = [
      ...walk("apps/web/app"),
      ...walk("apps/web/components"),
      ...walk("apps/web/lib"),
      "apps/web/public/llms.txt",
      "apps/web/public/agents.md",
      "apps/web/public/.well-known/agent-card.json",
      "apps/web/public/.well-known/ai-agent.json",
    ];
    const hits: string[] = [];
    for (const file of files) {
      const lines = read(file).split("\n");
      lines.forEach((line, index) => {
        const match = IMPLIED_MOVES.exec(line);
        if (!match) return;
        if (ALLOWED.some((allowed) => allowed.file === file && line.includes(allowed.text))) return;
        hits.push(`${file}:${index + 1}: ${match[0]}`);
      });
    }
    expect(hits).toEqual([]);
  });

  test("every 2026-12b ad and every /lp route note", () => {
    for (const id of AD_2026_12B_IDS) for (const format of ["feed", "story"] as const) {
      const element = ad2026_12bElement(id, format);
      if (element) expect(text(renderToStaticMarkup(element)), `${id} ${format}`).not.toMatch(IMPLIED_MOVES);
    }
    for (const landing of AD_LANDINGS) expect(JSON.stringify(landing), landing.id).not.toMatch(IMPLIED_MOVES);
    const storeOps = AD_LANDINGS.find((landing) => landing.id === "map-route-store-ops")!;
    expect(storeOps.proof).toMatchObject({ note: "Example route. Operations Manager lists Store Manager as a background in our job-title catalog." });
  });

  test("role pages: the backgrounds section says what the list is", () => {
    const html = text(renderToStaticMarkup(React.createElement(RolePageBody, { view: buildRolePageView(getFamily("operations-manager")!) })));
    expect(html).toContain("Backgrounds this title draws on");
    expect(html).toContain("Titles our job-title catalog lists as backgrounds for an Operations Manager job:");
    expect(html).not.toMatch(IMPLIED_MOVES);
  });

  test("/careers-after keeps its search phrases and drops the implied moves", async () => {
    expect(String(careersAfterIndexMetadata.title)).toContain("Careers after your current job");
    expect(JSON.stringify(careersAfterIndexMetadata)).not.toMatch(IMPLIED_MOVES);
    const index = text(renderToStaticMarkup(await CareersAfterIndexPage()));
    expect(index).toContain("Careers after your current job");
    expect(index).not.toMatch(IMPLIED_MOVES);

    const params = Promise.resolve({ origin: "teacher" });
    const meta = await careersAfterMetadata({ params });
    expect(String(meta.title)).toContain("Jobs for former teachers");
    expect(JSON.stringify(meta)).not.toMatch(IMPLIED_MOVES);
    const html = renderToStaticMarkup(await CareersAfterOriginPage({ params: Promise.resolve({ origin: "teacher" }) }));
    const body = text(html);
    expect(html).toMatch(/<h1[^>]*>Jobs for former teachers<\/h1>/);
    expect(body).toContain("list a teacher as a background in our job-title catalog");
    expect(html).toContain('"name":"Jobs for former teachers"');
    expect(body).not.toMatch(IMPLIED_MOVES);
  });

  test("the allow-list stays short and every entry is still needed", () => {
    expect(ALLOWED.length).toBeLessThanOrEqual(3);
    for (const allowed of ALLOWED) expect(read(allowed.file), allowed.file).toContain(allowed.text);
  });
});
