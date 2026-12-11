import { readFileSync } from "node:fs";
import path from "node:path";
import React, { createElement } from "react";
import { describe, expect, test, vi } from "vitest";
// eslint-disable-next-line import/no-relative-packages -- matches existing test convention
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { createProject, describeCareerMapRole, EXAMPLE_CAREER_MAP, resetStateForTests, upsertUserProfile, type CareerMap } from "@aitutor/shared";

vi.stubGlobal("React", React);

import {
  SITE_ACCENT_IDS,
  SITE_STYLE_IDS,
  contrastRatio,
  normalizeSiteAccent,
  normalizeSiteStyle,
  siteStyleContrastPairs,
} from "@/lib/proof/site-style";
import { normalizeProofWebsiteConfig } from "@/lib/proof/website-config";
import { ProofSitePage, cleanToolNames, resolveSiteLook, type ProofSitePageData } from "@/components/proof/site-page";
import { buildProofPageData } from "@/lib/proof/website-page-data";
import { readSiteLook, saveSiteLook } from "@/lib/proof/site-api";
import { EXAMPLE_PROFILES, EXAMPLE_PROFILE_HANDLES } from "@/components/proof/example-profile";
import { RESERVED_PROFILE_HANDLES } from "@/lib/reserved-handles";

const read = (file: string) => readFileSync(path.resolve(process.cwd(), file), "utf8");

const MINIMAL: ProofSitePageData = {
  handle: "sam-ng",
  name: "Sam Ng",
  newTitle: "Payroll Specialist",
  tagline: "I run payroll for a small team.",
  bio: "",
  translations: [{ before: "Keyed timesheets", now: "Payroll data entry" }],
  contactEmail: null,
  linkedinUrl: null,
  built: [],
};

function renderPage(data: ProofSitePageData, props: Record<string, unknown> = {}) {
  return renderToStaticMarkup(createElement(ProofSitePage, { data, variant: "public", footerNote: "", ...props }));
}

describe("site style contrast", () => {
  test("all 36 style and accent pairs meet 4.5:1 for every text colour the page paints", () => {
    let pairs = 0;
    const failures: string[] = [];
    for (const style of SITE_STYLE_IDS) {
      for (const accent of SITE_ACCENT_IDS) {
        pairs += 1;
        for (const pair of siteStyleContrastPairs(style, accent)) {
          const ratio = contrastRatio(pair.fg, pair.bg);
          if (ratio < 4.5) failures.push(`${style}/${accent} ${pair.name}: ${ratio.toFixed(2)}`);
        }
      }
    }
    expect(pairs).toBe(36);
    expect(failures).toEqual([]);
  });

  test("contrast math matches known values", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
  });
});

describe("six styles", () => {
  test("every style renders the same content structure with its own look", () => {
    for (const style of SITE_STYLE_IDS) {
      const html = renderPage(MINIMAL, { style, accent: "blue" });
      expect(html).toContain(`data-site-style="${style}"`);
      expect(html).toContain('data-site-accent="blue"');
      expect(html).toContain("--ps-accent:");
      expect(html).toContain(">Sam Ng</h1>");
      expect(html).toContain('data-testid="proof-site-title">Payroll Specialist</p>');
      expect(html).toContain('data-testid="proof-site-checking"');
      expect(html).toContain('data-testid="proof-site-credit"');
    }
  });

  test("style and accent fall back to the defaults when missing or invalid", () => {
    expect(normalizeSiteStyle(undefined)).toBe("plain");
    expect(normalizeSiteStyle("neon")).toBe("plain");
    expect(normalizeSiteAccent(42)).toBe("green");
    expect(resolveSiteLook({ style: "x", accent: "y" })).toEqual({ style: "plain", accent: "green" });
    expect(resolveSiteLook({ website: { style: "grid" } })).toEqual({ style: "grid", accent: "green" });
    const config = normalizeProofWebsiteConfig({ style: "rainbow", accent: "pink" });
    expect([config.style, config.accent]).toEqual(["plain", "green"]);
    expect([normalizeProofWebsiteConfig({}).style, normalizeProofWebsiteConfig(null).accent]).toEqual(["plain", "green"]);
    // An older design with only a theme keeps a similar look.
    expect(normalizeProofWebsiteConfig({ theme: "studio-dark" }).style).toBe("night");
    expect(normalizeProofWebsiteConfig({ theme: "studio-dark", style: "signal", accent: "red" })).toMatchObject({ style: "signal", accent: "red" });
    const html = renderPage(MINIMAL, { style: "bogus", accent: "bogus" });
    expect(html).toContain('data-site-style="plain"');
    expect(html).toContain('data-site-accent="green"');
  });

  test("style storage reads defaults when nothing is saved and keeps the rest of the design on save", async () => {
    expect(await readSiteLook("no-design-yet")).toEqual({ style: "plain", accent: "green" });
    expect(await saveSiteLook("look-1", { style: "ledger", accent: "not-a-colour" })).toBe(true);
    expect(await readSiteLook("look-1")).toEqual({ style: "ledger", accent: "green" });
    expect(await saveSiteLook("look-1", {})).toBe(true);
    expect(await readSiteLook("look-1")).toEqual({ style: "ledger", accent: "green" });
  });

  test("style fonts load from one stylesheet link on the public route only, with display swap", async () => {
    const { SITE_FONT_STYLESHEET_HREF } = await import("@/app/u/[handle]/site-fonts");
    const url = new URL(SITE_FONT_STYLESHEET_HREF);
    expect(url.origin).toBe("https://fonts.googleapis.com");
    expect(url.searchParams.get("display")).toBe("swap");
    expect(url.searchParams.getAll("family").map((family) => family.split(":")[0])).toEqual([
      "IBM Plex Mono",
      "IBM Plex Sans",
      "Source Serif 4",
      "Space Grotesk",
    ]);
    expect(read("apps/web/app/u/[handle]/layout.tsx")).toContain("SITE_FONT_STYLESHEET_HREF");
    expect(read("apps/web/app/layout.tsx")).not.toContain("site-fonts");
  });

  test("the page module has no gradients, shadows on content, or glass", () => {
    const css = read("apps/web/components/proof/site-page.module.css");
    expect(css).not.toMatch(/gradient\(/);
    expect(css).not.toMatch(/backdrop-filter/);
    expect(css).not.toMatch(/box-shadow: (?!inset)/);
  });
});

describe("content rules", () => {
  test("a page with only a name, a title and one line is still complete, with every empty section left out", () => {
    const html = renderPage(MINIMAL);
    expect(html).toContain("I run payroll for a small team.");
    for (const id of ["proof-site-facts", "proof-site-built", "proof-site-skills", "profile-build-log", "proof-site-next", "proof-site-tools", "proof-site-contact"]) {
      expect(html, id).not.toContain(`data-testid="${id}"`);
    }
    // The cheat sheet never renders.
    expect(html).not.toContain("Keyed timesheets");
    expect(html).not.toContain("Payroll data entry");
  });

  test("a zero is never shown as a stat", () => {
    const html = renderPage({ ...MINIMAL, facts: [{ label: "Skills checked", value: "0" }, { label: "Last build", value: "Dec 2, 2026" }] });
    expect(html).not.toContain("Skills checked");
    expect(html).toContain("Last build");
  });

  test("tools: a plain comma line without junk entries", () => {
    expect(cleanToolNames(["Excel", "l;asdkas;l;lqs", "  n8n ", "excel", "!!", "a", "C++", "R", "Google Sheets", 7, "x;y;z;w", "Node.js"])).toEqual(["Excel", "n8n", "Google Sheets", "Node.js"]);
    const html = renderPage({ ...MINIMAL, tools: ["Excel", "l;asdkas;l;lqs", "Zapier"] });
    expect(html).toContain("Tools I use:</span> Excel, Zapier.");
    expect(html).not.toContain("l;asdkas");
  });

  test("the title comes from the Career Map's posted title, and a retired id resolves", () => {
    resetStateForTests();
    const profile = upsertUserProfile({ id: "map-title-1", handle: "map-title", name: "Map Title", published: true, skills: [], tools: [], socialLinks: {} });
    const map = { ...EXAMPLE_CAREER_MAP, primary: { ...EXAMPLE_CAREER_MAP.primary, titleId: "lifecycle-automation-lead", postedTitle: null } } as unknown as CareerMap;
    const expected = describeCareerMapRole({ titleId: "lifecycle-automation-lead" }, { previousTitle: map.person.previousTitle })?.postedTitle;
    expect(expected).toBeTruthy();
    const data = buildProofPageData({ profile, site: null, projects: [], map });
    expect(data.newTitle).toBe(expected);
    expect(data.newTitle).not.toContain("lifecycle-automation-lead");
    // No map and no chosen title: no title, never the onboarding headline.
    expect(buildProofPageData({ profile, site: null, projects: [] }).newTitle).toBe("");
  });

  test("planned and empty projects are never portfolio, only 'working on next'", () => {
    resetStateForTests();
    const profile = upsertUserProfile({ id: "planned-1", handle: "planned-user", name: "Planned User", published: true, skills: [], tools: [], socialLinks: {} });
    createProject({ userId: profile.id, title: "Shift planner", description: "Not built yet." });
    const data = buildProofPageData({ profile, site: null, projects: [] });
    expect(data.built).toEqual([]);
  });

  test("brand appears once in the footer credit, plus the checking statement", () => {
    const html = renderPage(MINIMAL);
    expect(html.match(/Made with My AI Skill Tutor/g)).toHaveLength(1);
    expect(html).toContain("checked by My AI Skill Tutor against work Sam submitted, not self-reported.");
    expect(html).not.toContain("A proof page on");
  });
});

describe("example profiles", () => {
  test("four fictional people, each with a catalog title, a lede, 1-2 built things and 2-3 build-log titles", () => {
    expect(EXAMPLE_PROFILE_HANDLES).toEqual(["maya-ortiz", "renee-alvarez", "marcus-bell", "dana-kowalski"]);
    const styles = new Set<string>();
    const accents = new Set<string>();
    for (const example of EXAMPLE_PROFILES) {
      const data = example.data();
      styles.add(example.style);
      accents.add(example.accent);
      expect(data.newTitle).toBe(describeCareerMapRole({ titleId: example.titleId, postedTitle: data.newTitle })?.postedTitle);
      expect(data.tagline.length).toBeGreaterThan(20);
      expect(data.built.length).toBeGreaterThanOrEqual(1);
      expect(data.built.length).toBeLessThanOrEqual(2);
      expect(data.buildLog?.length ?? 0).toBeGreaterThanOrEqual(2);
      expect(data.buildLog?.length ?? 0).toBeLessThanOrEqual(3);
      expect(data.translations).toEqual([]);
      expect(RESERVED_PROFILE_HANDLES as readonly string[]).toContain(example.handle);
      const text = JSON.stringify(data);
      expect(text).not.toContain("—");
      expect(text).not.toMatch(/\d+%/);
    }
    expect(styles.size).toBe(4);
    expect(accents.size).toBe(4);
  });

  test("titles: Maya shows her top match, Product Marketing Manager; AP, support and maintenance use their posted titles", () => {
    const titles = Object.fromEntries(EXAMPLE_PROFILES.map((example) => [example.handle, example.data().newTitle]));
    expect(titles).toEqual({
      "maya-ortiz": "Product Marketing Manager",
      "renee-alvarez": "Accounts Payable Specialist",
      "marcus-bell": "Customer Support Specialist",
      "dana-kowalski": "Maintenance Technician",
    });
  });

  test("the sitemap lists every example", () => {
    expect(read("apps/web/app/sitemap.ts")).toContain("EXAMPLE_PROFILE_HANDLES.map");
  });

  test("landing and gallery copy no longer say the public site shows translated skills", () => {
    expect(read("apps/web/components/landing/landing-content.ts")).not.toContain("translated skills, and");
    expect(read("apps/web/app/gallery/page.tsx")).not.toContain("what their old work has become");
  });
});
