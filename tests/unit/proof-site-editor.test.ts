import { describe, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import React, { createElement } from "react";
// eslint-disable-next-line import/no-relative-packages -- matches existing test convention
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { EXAMPLE_CAREER_MAP, type ProofSite } from "@aitutor/shared";

vi.stubGlobal("React", React);
vi.mock("@/lib/analytics", () => ({ captureAnalyticsEvent: vi.fn() }));

import { SiteEditor, type SiteEditorInitial } from "@/components/proof/site-editor";

const SITE: ProofSite = {
  learnerProfileId: "p1",
  careerMapId: "m1",
  newTitle: "Go-to-Market Engineer",
  previousRole: "Senior Marketing Manager",
  tagline: "I turn launch plans into AI workflows.",
  bio: "Seven years of launches and lifecycle email, now built as AI workflows.",
  translations: [{ before: "Planned 4 global game launches", now: "Builds AI launch workflows" }],
  contactEmail: null,
  linkedinUrl: null,
  createdAt: "2026-11-24T00:00:00.000Z",
  updatedAt: "2026-11-24T00:00:00.000Z",
};

const MAP_VIEW = { token: "tok", status: "completed" as const, map: EXAMPLE_CAREER_MAP, createdAt: "2026-11-24T00:00:00.000Z", hasEmail: false, linked: true };

function render(overrides: Partial<SiteEditorInitial>) {
  const initial: SiteEditorInitial = {
    site: null,
    profile: { handle: "pat-rivera", name: "Pat Rivera", published: false },
    map: null,
    siteLive: false,
    siteUrl: "https://www.myaiskilltutor.com",
    ...overrides,
  };
  return renderToStaticMarkup(createElement(SiteEditor, { initial }));
}

describe("proof site editor states", () => {
  test("no map yet: sends them to /map", () => {
    const html = render({});
    expect(html).toContain('data-testid="proof-site-no-map"');
    expect(html).toContain('href="/map"');
    expect(html).not.toContain("Draft it from my map");
    expect(html).not.toContain("<form");
  });

  test("map but no site: offers the draft", () => {
    const html = render({ map: MAP_VIEW });
    expect(html).toContain('data-testid="proof-site-draft-offer"');
    expect(html).toContain("Draft it from my map");
    expect(html).toContain("Your map points to Product Marketing Manager.");
  });

  test("saved draft: form, preview and publish", () => {
    const html = render({ site: SITE, map: MAP_VIEW });
    expect(html).toContain('data-state="draft"');
    expect(html).toContain("Not published");
    expect(html).toContain('data-testid="proof-site-publish"');
    expect(html).toContain(">Preview<");
    expect(html).toContain('href="/u/pat-rivera"');
    expect(html).toContain("<form");
    expect(html).toContain('value="Go-to-Market Engineer"');
    expect(html).toContain("Redraft from my map");
    expect(html).not.toContain("Unpublish");
  });

  test("published: public URL, copy link, view page, unpublish", () => {
    const html = render({ site: SITE, siteLive: true, profile: { handle: "pat-rivera", name: "Pat Rivera", published: true } });
    expect(html).toContain('data-state="live"');
    expect(html).toContain("https://www.myaiskilltutor.com/u/pat-rivera");
    expect(html).toContain("Copy link");
    expect(html).toContain("View page");
    expect(html).toContain('data-testid="proof-site-unpublish"');
    expect(html).not.toContain('data-testid="proof-site-publish"');
  });

  test("published: the learner's own subdomain address, with its own copy button", () => {
    const html = render({
      site: SITE,
      siteLive: true,
      profile: { handle: "pat-rivera", name: "Pat Rivera", published: true },
      learnerSitesDomain: "myaiskilltutor.app",
    });
    expect(html).toContain('data-testid="proof-site-own-address"');
    expect(html).toContain("https://pat-rivera.myaiskilltutor.app");
    expect(html).toContain('data-testid="proof-site-copy-subdomain"');
    expect(html).toContain("Copy address");
    // The /u/ link stays alongside.
    expect(html).toContain("https://www.myaiskilltutor.com/u/pat-rivera");
  });

  test("the own address is not shown while the site is a draft, or without a configured domain", () => {
    const draft = render({ site: SITE, map: MAP_VIEW, learnerSitesDomain: "myaiskilltutor.app" });
    expect(draft).not.toContain("pat-rivera.myaiskilltutor.app");
    const noDomain = render({ site: SITE, siteLive: true, profile: { handle: "pat-rivera", name: "Pat Rivera", published: true } });
    expect(noDomain).not.toContain('data-testid="proof-site-own-address"');
  });

  test("profile already public, site never published from the editor: still a draft, publish replaces the earlier page", () => {
    const html = render({ site: SITE, map: MAP_VIEW, siteLive: false, profile: { handle: "pat-rivera", name: "Pat Rivera", published: true } });
    expect(html).toContain('data-state="draft"');
    expect(html).toContain("Not published");
    expect(html).toContain("Visitors still see your earlier profile page.");
    expect(html).toContain('data-testid="proof-site-publish"');
    expect(html).toContain(">Preview<");
    expect(html).not.toContain('data-testid="proof-site-unpublish"');
    expect(html).not.toContain("Anyone with the link can see your page.");
  });

  test("fires proof_site_published only after a successful publish call", () => {
    const source = readFileSync(path.resolve(process.cwd(), "apps/web/components/proof/site-editor.tsx"), "utf8");
    const publishBody = source.slice(source.indexOf("async function publish()"), source.indexOf("async function unpublish()"));
    expect(publishBody).toContain('"/api/proof/site/publish"');
    expect(publishBody.indexOf("if (!result.ok)")).toBeLessThan(publishBody.indexOf('captureAnalyticsEvent("proof_site_published"'));
  });
});

describe("private cheat sheet and style", () => {
  test("translations sit under the private cheat-sheet heading as 'X was like -> Y is now'", () => {
    const html = render({ site: SITE, map: MAP_VIEW });
    expect(html).toContain('data-testid="proof-site-cheat-sheet"');
    expect(html).toContain("Your cheat sheet (private)");
    expect(html).toContain(
      "Only you see this. Use it to prepare for interviews and to read job postings: what you did, and what postings call it now.",
    );
    const cheat = html.slice(html.indexOf('data-testid="proof-site-cheat-sheet"'));
    expect(cheat).toContain('value="Planned 4 global game launches"');
    expect(cheat).toContain("was like →");
    expect(cheat).toContain('value="Builds AI launch workflows"');
    expect(cheat).toContain("is now");
    // The old public-facing heading is gone.
    expect(html).not.toContain("What your work has become");
  });

  test("the intro no longer promises a public page of what old work has become", () => {
    const html = render({ site: SITE });
    expect(html).not.toContain("what your old work has become");
    expect(html).toContain("One public page with your title, the things you built, the skills you have had checked and your build log.");
  });

  test("style section: six tiles drawn with the person's name and six accent swatches, saved selection checked", () => {
    const html = render({ site: SITE, style: "grid", accent: "amber" });
    expect(html).toContain('data-testid="proof-site-style"');
    for (const style of ["plain", "ledger", "night", "signal", "grid", "studio"]) expect(html).toContain(`data-testid="site-style-${style}"`);
    for (const accent of ["green", "blue", "violet", "red", "amber", "slate"]) expect(html).toContain(`data-testid="site-accent-${accent}"`);
    expect(html.match(/Pat Rivera/g)?.length ?? 0).toBeGreaterThanOrEqual(6);
    expect(html).toMatch(/data-testid="site-style-grid" data-selected="true"/);
    expect(html).toMatch(/data-testid="site-accent-amber" data-selected="true"/);
    // Native radios: keyboard reachable and arrow-key navigable.
    expect(html.match(/type="radio"/g)).toHaveLength(12);
  });

  test("a missing or unknown saved style falls back to Plain and green", () => {
    const html = render({ site: SITE, style: "neon" as never, accent: undefined });
    expect(html).toMatch(/data-testid="site-style-plain" data-selected="true"/);
    expect(html).toMatch(/data-testid="site-accent-green" data-selected="true"/);
  });

  test("the map prefill uses the posted title", () => {
    const source = readFileSync(path.resolve(process.cwd(), "apps/web/components/proof/site-editor.tsx"), "utf8");
    expect(source).toContain("describeCareerMapRole");
    expect(source).not.toContain("getCareerMapTitle");
  });
});
