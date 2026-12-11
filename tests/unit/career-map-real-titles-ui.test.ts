import { describe, expect, test, vi } from "vitest";
import React, { createElement } from "react";

// Foundation components rely on the automatic JSX runtime; vitest compiles JSX
// with the classic runtime, so React has to be global here.
(globalThis as { React?: typeof React }).React = React;
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import {
  EXAMPLE_CAREER_MAP,
  describeCareerMapRole,
  describeCareerMapRoles,
  getFamily,
  guardResumeUpdate,
  type CareerMap,
} from "@aitutor/shared";

vi.mock("@/lib/analytics", () => ({
  captureAnalyticsEvent: vi.fn(),
  getOrCreateFunnelVisitorId: vi.fn(() => "visitor_test"),
}));
vi.mock("../../apps/web/node_modules/next/navigation.js", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/lib/career-map/store", () => ({ getLatestCareerMapForProfile: vi.fn() }));
vi.mock("@/lib/proof/site-store", () => ({ getProofSiteStatus: vi.fn() }));
vi.mock("@/lib/voice-model/store", () => ({ getVoiceModelStatus: vi.fn() }));
vi.mock("@/lib/build-log/store", () => ({ getBuildLogStatus: vi.fn() }));

import { CareerMapResult } from "../../apps/web/components/career-map/career-map-result";
import { RouteCareerMapView } from "../../apps/web/components/dashboard/route-career-map-view";
import { YourRouteCard } from "../../apps/web/components/dashboard/route-card";
import type { ProofStatuses } from "../../apps/web/components/dashboard/route-pieces";
import { TranslationList } from "../../apps/web/components/remap/translation-list";
import { buildCareerMapEmail } from "../../apps/web/lib/career-map/email";
import { buildProofSiteDraftPrompt } from "../../apps/web/lib/proof/site-draft";
import { LEGACY_STORED_MAP } from "./career-map-fixtures";

const allEmpty: ProofStatuses = {
  site: { state: "empty", summary: "No site yet." },
  model: { state: "empty", summary: "Add 5 writing samples to tune it." },
  log: { state: "empty", summary: "No posts yet." },
};

function renderResult(map: CareerMap) {
  return renderToStaticMarkup(
    createElement(CareerMapResult, {
      mapId: "map-1",
      token: "tok_abcdefghijklmnop",
      map,
      source: "paste",
      hasEmail: false,
      signedIn: false,
      viewer: "owner",
      shareUrl: "https://www.myaiskilltutor.com/map/tok_abcdefghijklmnop",
    }),
  );
}

function renderDashboard(map: CareerMap) {
  return renderToStaticMarkup(
    createElement(RouteCareerMapView, {
      value: { token: "tok_example", map, createdAt: "2026-11-25T12:00:00.000Z", source: "paste" as const },
      statuses: allEmpty,
    }),
  );
}

function renderRouteCard(map: CareerMap) {
  return renderToStaticMarkup(
    createElement(YourRouteCard, {
      data: {
        map: { status: "ok", value: { token: "tok_example", map, createdAt: "2026-11-25T12:00:00.000Z", source: "paste" as const } },
        statuses: allEmpty,
      },
    }),
  );
}

/** Visible text only. */
function text(html: string) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

const LEGACY_IDS = ["lifecycle-automation-lead", "ai-content-strategist", "conversation-designer"];

describe("a new map shows real posted titles", () => {
  const roles = describeCareerMapRoles(EXAMPLE_CAREER_MAP);

  test("posted title, move label, dated count with one method line, and built search links", () => {
    const html = renderResult(EXAMPLE_CAREER_MAP);
    const body = text(html);
    const primary = roles.primary!;
    expect(primary.postedTitle).toBe("Product Marketing Manager");
    expect(html).toMatch(/<h1[^>]*>[\s\S]*Product Marketing Manager[\s\S]*<\/h1>/);
    if (primary.moveTypeLabel) expect(body).toContain(primary.moveTypeLabel);
    expect(html).toContain('data-testid="role-move-label"');
    expect(primary.count).not.toBeNull();
    expect(body).toContain(primary.count!.label);
    expect(primary.count!.label).toMatch(/\(checked [A-Z][a-z]{2} \d{1,2}, \d{4}\)/);
    expect((html.match(/data-testid="role-count-method"/g) ?? []).length).toBe(1);

    // Exact links for the posted title.
    expect(html).toContain(
      'href="https://www.linkedin.com/jobs/search/?keywords=%22Product%20Marketing%20Manager%22&amp;f_TPR=r2592000"',
    );
    expect(html).toContain('href="https://www.indeed.com/jobs?q=title%3A%28%22Product%20Marketing%20Manager%22%29"');
    const linkedin = html.match(/<a[^>]*data-testid="role-search-linkedin"[^>]*>/)![0];
    expect(linkedin).toContain('target="_blank"');
    expect(linkedin).toContain('rel="noopener noreferrer"');
    expect(body).not.toMatch(/LinkedIn[^.]{0,40}title only/i);

    expect(html).toContain('href="/roles/product-marketing-manager"');
    for (const alternate of roles.alternates) expect(body).toContain(alternate!.postedTitle);
    expect(body).not.toContain("Suggested job searches");
  });

  test("a stretch role shows 'A later step' with its barrier sentence", () => {
    const stretch = describeCareerMapRole({ titleId: "gtm-engineer" })!;
    expect(stretch.reach).toBe("stretch");
    const html = renderResult({ ...EXAMPLE_CAREER_MAP, primary: { ...EXAMPLE_CAREER_MAP.primary, titleId: "gtm-engineer" } });
    const body = text(html);
    expect(html).toContain('data-testid="role-reach-label"');
    expect(body).toContain("A later step");
    expect(stretch.barrier).toBeTruthy();
    expect(body).toContain(stretch.barrier!);
  });
});

describe("an old saved map (LEGACY_STORED_MAP) renders real titles", () => {
  const roles = describeCareerMapRoles(LEGACY_STORED_MAP);
  const posted = [roles.primary!, ...roles.alternates.map((role) => role!)].map((role) => role.postedTitle);
  const notes = [roles.primary!, ...roles.alternates.map((role) => role!)].flatMap((role) => (role.legacyNote ? [role.legacyNote] : []));

  test("the catalog resolves every retired id to a live posted title with a note", () => {
    expect(posted).toEqual(["Go-to-Market Engineer", "Marketing Operations Manager", "Content Manager", "Product Designer"]);
    expect(notes.length).toBe(3);
  });

  const surfaces: Array<[string, () => string]> = [
    ["result page", () => renderResult(LEGACY_STORED_MAP)],
    ["dashboard", () => renderDashboard(LEGACY_STORED_MAP)],
  ];

  for (const [name, renderSurface] of surfaces) {
    test(`${name}: posted titles, each legacy note once, no raw id or failed state`, () => {
      const html = renderSurface();
      const body = text(html);
      for (const title of posted) expect(body, title).toContain(title);
      for (const note of notes) expect(body.split(note).length - 1, note).toBe(1);
      for (const id of LEGACY_IDS) expect(html, id).not.toContain(id);
      for (const coined of ["Lifecycle Automation Lead", "AI Content Strategist", "Conversation Designer"]) {
        // The old title may appear only inside its legacy note.
        expect(body.replaceAll(notes.join(" "), "").split(coined).length - 1, coined).toBeLessThanOrEqual(notes.filter((note) => note.includes(coined)).length);
      }
      expect(body).not.toMatch(/couldn.t finish|could not finish|something went wrong/i);
    });
  }

  test("route card: posted title, no raw id", () => {
    const html = renderRouteCard(LEGACY_STORED_MAP);
    expect(text(html)).toContain("Go-to-Market Engineer");
    for (const id of LEGACY_IDS) expect(html).not.toContain(id);
  });

  test("email: posted titles and legacy notes, no raw id", () => {
    const email = buildCareerMapEmail({ map: LEGACY_STORED_MAP, mapUrl: "https://www.myaiskilltutor.com/map/tok" });
    expect(email.subject).toBe("Your Career Map: Go-to-Market Engineer and 3 more");
    for (const part of [email.html, email.text]) {
      const body = text(part);
      for (const title of posted) expect(body, title).toContain(title);
      for (const note of notes) expect(body, note).toContain(note);
      for (const id of LEGACY_IDS) expect(part, id).not.toContain(id);
    }
  });

  test("site draft prompt: posted title, no raw id", () => {
    const prompt = buildProofSiteDraftPrompt({ map: LEGACY_STORED_MAP, profile: { name: "Maya Ortiz" } });
    expect(prompt).toContain("Go-to-Market Engineer");
    for (const id of LEGACY_IDS) expect(prompt).not.toContain(id);
  });
});

describe("résumé lookup rows", () => {
  test("EXAMPLE vocabulary fields pass guardResumeUpdate against the chosen families", () => {
    const ids = [EXAMPLE_CAREER_MAP.primary.titleId, ...EXAMPLE_CAREER_MAP.alternates.map((role) => role.titleId)];
    const vocabulary = ids.flatMap((id) => getFamily(id)?.taskVocabulary ?? []);
    for (const row of EXAMPLE_CAREER_MAP.translations) {
      expect(row, row.before).not.toHaveProperty("updatedBullet");
      if (!row.postedAs && !row.expectedTool) continue;
      const result = guardResumeUpdate({
        lines: row.evidence,
        before: row.before,
        proposed: { postedAs: row.postedAs, expectedTool: row.expectedTool },
        vocabulary,
      });
      expect(result.dropped, row.before).toEqual([]);
    }
  });

  test("rows with the fields show the task name, its job title and a separate box for what employers ask for", () => {
    const row = EXAMPLE_CAREER_MAP.translations[0];
    const html = renderToStaticMarkup(createElement(TranslationList, { rows: [row] }));
    const body = text(html);
    expect(html).toContain('data-testid="resume-update"');
    expect(body).toContain("What this task is called now");
    expect(body).toContain(row.postedAs!);
    expect(body).toContain("A task in postings for Product Marketing Manager.");
    expect(body).toContain("Copy task name");
    expect(body).toContain("What employers ask for, not something you did");
    expect(body).toContain(`Postings for this job often ask for ${row.expectedTool}. Only put it on your résumé if you have used it.`);
    expect(body).not.toMatch(/current wording|Copy line|you know/i);
  });

  test("a stored map with the old reworded line renders without it", () => {
    const reworded = "Planned go-to-market for 4 global game launches";
    const legacy = { ...EXAMPLE_CAREER_MAP.translations[0], updatedBullet: reworded } as unknown as (typeof EXAMPLE_CAREER_MAP.translations)[number];
    const html = renderToStaticMarkup(createElement(TranslationList, { rows: [legacy] }));
    expect(html).toContain('data-testid="resume-update"');
    expect(html).not.toContain(reworded);
    expect(html).not.toContain("current wording");
    const page = renderResult({ ...EXAMPLE_CAREER_MAP, translations: [legacy, ...EXAMPLE_CAREER_MAP.translations.slice(1)] } as CareerMap);
    expect(page).not.toContain(reworded);
    expect(page).not.toContain("current wording");
    expect(page).toContain(EXAMPLE_CAREER_MAP.translations[0].evidence);
  });

  test("withoutRewordedLines drops the old field from stored maps and leaves new ones alone", async () => {
    const { withoutRewordedLines } = await import("@aitutor/shared");
    expect(withoutRewordedLines(EXAMPLE_CAREER_MAP)).toBe(EXAMPLE_CAREER_MAP);
    const legacy = { ...EXAMPLE_CAREER_MAP, translations: [{ ...EXAMPLE_CAREER_MAP.translations[0], updatedBullet: "Reworded" }] };
    const cleaned = withoutRewordedLines(legacy);
    expect(cleaned.translations[0]).not.toHaveProperty("updatedBullet");
    expect(cleaned.translations[0].postedAs).toBe(EXAMPLE_CAREER_MAP.translations[0].postedAs);
  });

  test("rows without the fields render unchanged", () => {
    const { postedAs: _p, expectedTool: _e, ...plain } = EXAMPLE_CAREER_MAP.translations[0];
    const html = renderToStaticMarkup(createElement(TranslationList, { rows: [plain] }));
    expect(html).not.toContain('data-testid="resume-update"');
    expect(html).not.toContain("Postings for this job often ask for");
    expect(text(html)).toContain(plain.now);
  });

  test("the result page adds one intro sentence and the lookup tool link", () => {
    const html = renderResult(EXAMPLE_CAREER_MAP);
    expect((html.match(/data-testid="resume-update-intro"/g) ?? []).length).toBe(1);
    expect(html).toContain("Your line stays as you wrote it.");
    expect(html).toMatch(/<a[^>]*href="\/tools\/resume-updater"[^>]*>[^<]*Look up more résumé lines/);
  });
});

describe("top-match fit sentence", () => {
  test("a same-title match never says the job was done under a different title, and a later step leaves the sentence to its barrier", async () => {
    const { primaryFitSentence } = await import("../../apps/web/components/career-map/career-map-result");
    expect(primaryFitSentence("strong", { moveType: "same-title", reach: "open" })).toContain("still post this job under the title you hold");
    expect(primaryFitSentence("strong", { moveType: "same-title", reach: "open" })).not.toContain("different title");
    expect(primaryFitSentence("strong", { moveType: "new-title", reach: "stretch" })).toBeNull();
    expect(primaryFitSentence("strong", { moveType: "adjacent", reach: "open" })).toContain("under a different title");
    expect(primaryFitSentence("good", null)).toContain("core of it");
  });
});
