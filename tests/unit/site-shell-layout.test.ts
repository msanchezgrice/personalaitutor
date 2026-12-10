import { describe, expect, test } from "vitest";
import React, { createElement } from "react";
import { readFileSync } from "node:fs";
import path from "node:path";

// The components rely on the automatic JSX runtime; vitest compiles JSX with
// the classic runtime, so React has to be global here.
(globalThis as { React?: typeof React }).React = React;
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { FOOTER_GROUPS, FOOTER_LEGAL, RemapSiteFooter } from "../../apps/web/components/remap/site-chrome";
import { Breadcrumbs } from "../../apps/web/components/remap/breadcrumbs";
import { Crumbs } from "../../apps/web/components/roles/roles-parts";
import { RolesIndexBody } from "../../apps/web/components/roles/roles-index-view";
import { filterRoleRows, roleMatches, roleSearchText } from "../../apps/web/components/roles/roles-filter-logic";
import { buildRolesIndex } from "@/lib/career-catalog/pages";

const root = path.resolve(__dirname, "../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const hrefs = (html: string) => Array.from(html.matchAll(/<a href="([^"]+)"/g), (match) => match[1]!);

describe("site footer", () => {
  const html = renderToStaticMarkup(createElement(RemapSiteFooter));

  test("lists every destination exactly once", () => {
    const expected = [
      "/map",
      "/assessment",
      "/pricing",
      "/employers",
      "/tools",
      "/roles",
      "/tools/job-search",
      "/learn",
      "/remapped",
      "/gallery",
      "/privacy",
      "/terms",
    ];
    const found = hrefs(html);
    expect([...found].sort()).toEqual([...expected].sort());
    expect(new Set(found).size).toBe(found.length);
  });

  test("groups links under headings, legal links in the bottom row", () => {
    for (const group of FOOTER_GROUPS) expect(html).toContain(`<h2 class="rm-footer__heading">${group.heading}</h2>`);
    expect(FOOTER_GROUPS.length).toBeGreaterThanOrEqual(3);
    const bottom = html.slice(html.indexOf("rm-footer__bottom"));
    for (const link of FOOTER_LEGAL) expect(bottom).toContain(`href="${link.href}"`);
    for (const testId of ["footer-roles", "footer-tools", "footer-privacy", "footer-terms"]) expect(html).toContain(`data-testid="${testId}"`);
  });

  test("no page appends duplicate footer links", () => {
    for (const file of [
      "apps/web/app/tools/page.tsx",
      "apps/web/app/tools/resume-updater/page.tsx",
      "apps/web/app/tools/job-search/page.tsx",
      "apps/web/app/tools/job-title-translator/page.tsx",
      "apps/web/app/roles/page.tsx",
      "apps/web/app/roles/[id]/page.tsx",
      "apps/web/app/mcp/page.tsx",
      "apps/web/app/careers-after/page.tsx",
      "apps/web/app/careers-after/[origin]/page.tsx",
    ]) {
      expect(read(file), file).not.toContain("<RemapSiteFooter>");
    }
  });
});

describe("breadcrumbs", () => {
  test("links earlier steps and marks the current page", () => {
    const html = renderToStaticMarkup(createElement(Breadcrumbs, { items: [{ href: "/tools", label: "Free tools" }, { label: "Résumé updater" }] }));
    expect(html).toContain('<nav aria-label="Breadcrumb"><ol class="rm-crumbs">');
    expect(html).toContain('<a href="/tools">Free tools</a>');
    expect(html).toMatch(/<li aria-current="page"><span>Résumé updater<\/span><\/li>/);
    expect(html.match(/<li/g)).toHaveLength(2);
  });

  test("catalog pages, guides and career tools use the shared component", () => {
    expect(Crumbs).toBe(Breadcrumbs);
    for (const file of ["apps/web/app/learn/[slug]/page.tsx", "apps/web/app/tools/career-remapping/page.tsx"]) {
      const source = read(file);
      expect(source, file).toContain("<Breadcrumbs items=");
      expect(source, file).not.toContain("styles.crumbs");
    }
  });
});

describe("roles index", () => {
  const index = buildRolesIndex();
  const html = renderToStaticMarkup(createElement(RolesIndexBody, { index, siteUrl: "https://www.example.com" }));

  test("every family is linked in the server HTML, grouped by field", () => {
    for (const group of index.groups) {
      const start = html.indexOf(`data-role-group="${group.field}"`);
      expect(start, group.field).toBeGreaterThan(-1);
      const next = html.indexOf("data-role-group=", start + 1);
      const section = html.slice(start, next === -1 ? undefined : next);
      for (const family of group.families) {
        expect(section, family.id).toContain(`href="${family.url}"`);
        expect(section, family.id).toContain(`data-role-row="${family.id}"`);
      }
      expect(html).toContain(`href="#field-${group.field}"`);
    }
    expect(html.match(/data-role-row="/g)).toHaveLength(index.familyCount);
  });

  test("every posted count is shown", () => {
    for (const family of index.groups.flatMap((group) => group.families)) {
      for (const view of family.postedAs) expect(html, `${family.id}: ${view.title}`).toContain(view.count.toLocaleString("en-US"));
    }
  });

  test("has a labelled filter box", () => {
    expect(html).toContain('<label class="rm-label" for="roles-filter-input">Filter jobs by title</label>');
    expect(html).toContain('id="roles-filter-input"');
  });

  test("the filter narrows the list", () => {
    const rows = index.groups.flatMap((group) =>
      group.families.map((family) => ({
        id: family.id,
        field: group.field,
        search: roleSearchText([family.title, group.label, family.kindLabel, ...family.postedAs.map((view) => view.title)]),
      })),
    );
    const all = filterRoleRows(rows, "");
    expect(all.rowIds.size).toBe(rows.length);

    const first = index.groups[0]!.families[0]!;
    const word = first.title.split(/\s+/).find((part) => part.length > 3) ?? first.title;
    const narrowed = filterRoleRows(rows, word.toUpperCase());
    expect(narrowed.rowIds.has(first.id)).toBe(true);
    expect(narrowed.rowIds.size).toBeLessThan(rows.length);
    for (const row of rows) expect(narrowed.rowIds.has(row.id)).toBe(row.search.includes(word.toLowerCase()));
    for (const field of narrowed.fields) expect(rows.some((row) => row.field === field && narrowed.rowIds.has(row.id))).toBe(true);

    expect(filterRoleRows(rows, "zzqx-no-such-title").rowIds.size).toBe(0);
  });

  test("matching ignores case and accents and needs every word", () => {
    const search = roleSearchText(["Résumé Writer", "Marketing"]);
    expect(roleMatches(search, "resume")).toBe(true);
    expect(roleMatches(search, "RÉSUMÉ marketing")).toBe(true);
    expect(roleMatches(search, "resume nurse")).toBe(false);
    expect(roleMatches(search, "   ")).toBe(true);
  });
});
