import { beforeEach, describe, expect, test, vi } from "vitest";
import React, { createElement } from "react";
// eslint-disable-next-line import/no-relative-packages -- matches existing test convention
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { resetStateForTests, upsertUserProfile } from "@aitutor/shared";

/**
 * Proof Website Builder: config normalizer, zero-migration store, the
 * authenticated /api/proof/website route, themed ProofSitePage rendering,
 * the builder UI shell, and the /u/[handle] wiring (proof-site and
 * website-only learners).
 */

vi.stubGlobal("React", React);

const mocks = vi.hoisted(() => ({
  getAuthSeed: vi.fn(async () => null as { userId: string } | null),
  revalidated: [] as string[][],
}));
vi.mock("@/lib/auth", () => ({ getAuthSeed: mocks.getAuthSeed }));
vi.mock("@/components/proof/profile-voice-model-section", () => ({
  ProfileVoiceModelSection: () => createElement("section", { "data-stub": "voice-model" }),
}));
vi.mock("@/components/proof/profile-model-lab-section", () => ({
  ProfileModelLabSection: () => createElement("section", { "data-stub": "model-lab" }),
}));
vi.mock("@/components/proof/profile-build-log-section", () => ({
  ProfileBuildLogSection: () => createElement("section", { "data-stub": "build-log" }),
}));

import {
  CASE_STUDY_STARTERS,
  DEMO_PROOF_WEBSITE_CONFIG,
  PROOF_WEBSITE_LIMITS,
  PROOF_WEBSITE_THEMES,
  cleanWebsiteText,
  defaultProofWebsiteConfig,
  normalizeProofWebsiteConfig,
} from "@/lib/proof/website-config";
import { getProofWebsiteConfig, resetProofWebsiteStoreForTests, saveProofWebsiteConfig } from "@/lib/proof/website-store";
import { ProofSitePage, type ProofSitePageData } from "@/components/proof/site-page";
import { WebsiteBuilder } from "@/components/proof/website-builder";
import { ProofTabs } from "@/components/proof/proof-tabs";
import PublicProfilePage, { generateMetadata } from "@/app/u/[handle]/page";
import { resetProofSiteStateForTests, upsertProofSite } from "@/lib/proof/site-store";
import { recordProofSitePublished } from "@/lib/proof/site-publication";

const baseData: ProofSitePageData = {
  handle: "riley-park",
  name: "Riley Park",
  newTitle: "AI Operations Analyst",
  tagline: "I ran clinic schedules for nine years. I am taking that into AI operations.",
  bio: "Nine years of clinic operations: schedules, intake, and the daily huddle.",
  translations: [{ before: "Built the weekly staffing grid", now: "Designs AI-assisted scheduling checks" }],
  contactEmail: null,
  linkedinUrl: null,
  built: [],
};

function seedLearner(options: { published?: boolean; id?: string; handle?: string } = {}) {
  return upsertUserProfile({
    id: options.id ?? "learner-web-1",
    handle: options.handle ?? "riley-park",
    name: "Riley Park",
    headline: "Clinic Operations Manager",
    bio: "Profile bio for Riley.",
    careerPathId: "operations",
    published: options.published ?? true,
    skills: [],
    tools: [],
    socialLinks: {},
  });
}

async function render(handle: string) {
  const element = await PublicProfilePage({ params: Promise.resolve({ handle }) });
  return renderToStaticMarkup(element);
}

beforeEach(() => {
  resetStateForTests();
  resetProofSiteStateForTests();
  resetProofWebsiteStoreForTests();
  mocks.getAuthSeed.mockResolvedValue(null);
  mocks.revalidated.length = 0;
});

describe("website config normalizer", () => {
  test("ships exactly the three editorial themes, with Warm Editorial as the default", () => {
    expect(PROOF_WEBSITE_THEMES.map((theme) => theme.label)).toEqual(["Warm Editorial", "Studio Dark", "Executive Clean"]);
    const config = defaultProofWebsiteConfig();
    expect(config.theme).toBe("warm-editorial");
    expect(config.caseStudies).toEqual([]);
    expect(config.sections).toEqual({ tool: true, sandbox: true, badges: true, translations: true });
  });

  test("rejects unknown themes and bounds every text field", () => {
    const config = normalizeProofWebsiteConfig({
      theme: "neon-gradient",
      heroHeadline: "x".repeat(500),
      targetTitle: "  Senior   AI   Ops\nLead  ",
      story: "Line one\r\n\r\n\r\n\r\nLine two\u0000\u202e",
      sections: { tool: false, sandbox: "yes" },
    });
    expect(config.theme).toBe("warm-editorial");
    expect(config.heroHeadline).toHaveLength(PROOF_WEBSITE_LIMITS.heroHeadline);
    expect(config.targetTitle).toBe("Senior AI Ops Lead");
    expect(config.story).toBe("Line one\n\nLine two");
    expect(config.sections).toEqual({ tool: false, sandbox: true, badges: true, translations: true });
  });

  test("case studies: incomplete ones dropped, ids de-duplicated, max six", () => {
    const valid = { id: "same", title: "Shift planner", context: "Gaps", approach: "", outcome: "", metric: "" };
    const config = normalizeProofWebsiteConfig({
      caseStudies: [
        { title: "", context: "no title" },
        { title: "Title only" },
        "not an object",
        ...Array.from({ length: 9 }, () => valid),
      ],
    });
    expect(config.caseStudies).toHaveLength(PROOF_WEBSITE_LIMITS.caseStudies);
    expect(new Set(config.caseStudies.map((study) => study.id)).size).toBe(PROOF_WEBSITE_LIMITS.caseStudies);
    expect(config.caseStudies[0]?.id).toBe("same");
    expect(config.caseStudies[1]?.id).toBe("same-2");
  });

  test("ids that are not slug-safe are replaced", () => {
    const config = normalizeProofWebsiteConfig({ caseStudies: [{ id: '"><img src=x>', title: "A", outcome: "B" }] });
    expect(config.caseStudies[0]?.id).toBe("case-1");
  });

  test("cleanWebsiteText strips bidi overrides and zero-width characters", () => {
    expect(cleanWebsiteText("Ops\u200b Lead\u202e", 40)).toBe("Ops Lead");
    expect(cleanWebsiteText(42, 40)).toBe("");
  });

  test("starter projects do not publish invented results for a learner", () => {
    for (const starter of CASE_STUDY_STARTERS) {
      expect(starter.metric).toBe("");
      expect(starter.outcome).toBe("");
    }
  });

  test("starters and the demo design are valid configs with no personal names", () => {
    expect(CASE_STUDY_STARTERS.length).toBeGreaterThanOrEqual(3);
    expect(DEMO_PROOF_WEBSITE_CONFIG.caseStudies).toHaveLength(3);
    expect(normalizeProofWebsiteConfig(DEMO_PROOF_WEBSITE_CONFIG)).toEqual(DEMO_PROOF_WEBSITE_CONFIG);
    expect(JSON.stringify({ CASE_STUDY_STARTERS, DEMO_PROOF_WEBSITE_CONFIG })).not.toMatch(/Miguel|Sanchez/i);
  });
});

describe("website store (zero-migration agent_jobs pattern)", () => {
  test("save, read back normalized, isolated per learner", async () => {
    expect(await getProofWebsiteConfig("learner-a")).toBeNull();
    const saved = await saveProofWebsiteConfig({
      learnerProfileId: "learner-a",
      config: { theme: "studio-dark", heroHeadline: "  Hello   world ", caseStudies: [{ title: "T", outcome: "O" }] },
    });
    expect(saved.updatedAt).toBeTruthy();
    const read = await getProofWebsiteConfig("learner-a");
    expect(read?.theme).toBe("studio-dark");
    expect(read?.heroHeadline).toBe("Hello world");
    expect(read?.caseStudies).toHaveLength(1);
    expect(await getProofWebsiteConfig("learner-b")).toBeNull();
  });

  test("fails closed without an explicit persistence mode or Supabase credentials", async () => {
    const saved = { ...process.env };
    delete process.env.PERSISTENCE_MODE;
    delete process.env.SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SUPABASE_SERVICE_KEY;
    try {
      expect(await getProofWebsiteConfig("learner-a")).toBeNull();
      await expect(saveProofWebsiteConfig({ learnerProfileId: "learner-a", config: {} })).rejects.toThrow("PERSISTENCE_MODE_REQUIRED");
    } finally {
      process.env = saved;
    }
  });
});

describe("/api/proof/website", () => {
  async function loadRoute(options: { signedIn?: boolean } = {}) {
    vi.resetModules();
    vi.doMock("@/lib/proof/site-access", () => ({
      resolveProofSiteAccess: async () =>
        options.signedIn === false
          ? { ok: false, response: new Response(JSON.stringify({ ok: false, error: { code: "UNAUTHENTICATED" } }), { status: 401 }) }
          : { ok: true, userId: "u1", profile: { id: "learner-route", handle: "riley-park", published: true } },
    }));
    vi.doMock("@/lib/proof/site-api", () => ({
      revalidatePublicProfile: async (handles: string[]) => {
        mocks.revalidated.push(handles);
      },
    }));
    const route = await import("@/app/api/proof/website/route");
    const store = await import("@/lib/proof/website-store");
    store.resetProofWebsiteStoreForTests();
    return { route, store };
  }

  function jsonRequest(method: string, body?: unknown) {
    return new Request("http://localhost/api/proof/website", {
      method,
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }) as unknown as import("next/server").NextRequest;
  }

  test("requires authentication", async () => {
    const { route } = await loadRoute({ signedIn: false });
    expect((await route.GET(jsonRequest("GET"))).status).toBe(401);
    expect((await route.PUT(jsonRequest("PUT", { config: { theme: "studio-dark" } }))).status).toBe(401);
  });

  test("GET returns defaults; PUT validates, normalizes, persists and refreshes the public page", async () => {
    const { route, store } = await loadRoute();
    const initial = await (await route.GET(jsonRequest("GET"))).json();
    expect(initial.saved).toBe(false);
    expect(initial.config.theme).toBe("warm-editorial");
    expect(initial.publicUrl).toBe("/u/riley-park");

    expect((await route.PUT(jsonRequest("PUT", { config: { theme: "rainbow" } }))).status).toBe(400);
    expect((await route.PUT(jsonRequest("PUT", {}))).status).toBe(400);
    expect((await route.PUT(jsonRequest("PUT", { config: { theme: "studio-dark", heroHeadline: "x".repeat(5000) } }))).status).toBe(400);

    const response = await route.PUT(
      jsonRequest("PUT", {
        config: {
          theme: "executive-clean",
          heroHeadline: "  <script>alert(1)</script> Ops, rebuilt  ",
          targetTitle: "AI Operations Analyst",
          caseStudies: [{ title: "Intake triage", context: "Paper forms", approach: "AI checklist + nurse review", outcome: "Same-day follow-up", metric: "Sample" }],
          sections: { badges: false },
        },
      }),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.config.theme).toBe("executive-clean");
    expect(body.config.heroHeadline).toBe("<script>alert(1)</script> Ops, rebuilt");
    expect(body.config.sections.badges).toBe(false);
    expect(mocks.revalidated).toContainEqual(["riley-park"]);
    expect((await store.getProofWebsiteConfig("learner-route"))?.caseStudies[0]?.title).toBe("Intake triage");
    const after = await (await route.GET(jsonRequest("GET"))).json();
    expect(after.saved).toBe(true);
  });
});

describe("themed ProofSitePage", () => {
  test("without a website design the page uses the default style (Plain, blue)", () => {
    const html = renderToStaticMarkup(createElement(ProofSitePage, { data: baseData, variant: "public", footerNote: "Footer" }));
    expect(html).toContain('data-testid="proof-site-page"');
    expect(html).toContain('data-site-style="plain"');
    expect(html).toContain('data-site-accent="blue"');
    expect(html).not.toContain("proof-site-case-studies");
  });

  test("an older saved theme maps to the closest style", () => {
    for (const [theme, style] of [["warm-editorial", "ledger"], ["studio-dark", "night"], ["executive-clean", "plain"]] as const) {
      const html = renderToStaticMarkup(createElement(ProofSitePage, { data: baseData, variant: "public", footerNote: "F", website: { theme } }));
      expect(html).toContain(`data-site-style="${style}"`);
    }
  });

  test("renders style, positioning headline and case studies; user copy is escaped text", () => {
    for (const style of ["plain", "ledger", "night", "signal", "grid", "studio"] as const) {
      const html = renderToStaticMarkup(
        createElement(ProofSitePage, {
          data: baseData,
          variant: "public",
          footerNote: "Footer",
          website: {
            style,
            heroHeadline: "<img src=x onerror=alert(1)> Nine years of clinics, rebuilt",
            caseStudies: [{ id: "c1", title: "Intake triage", context: "Paper intake", approach: "AI checklist with nurse sign-off", outcome: "Same-day follow-up", metric: "Sample data" }],
          },
        }),
      );
      expect(html).toContain(`data-site-style="${style}"`);
      expect(html).toContain('data-testid="proof-site-hero-headline"');
      expect(html).toContain("&lt;img src=x onerror=alert(1)&gt; Nine years of clinics, rebuilt");
      expect(html).not.toContain("<img src=x");
      expect(html).toContain('data-testid="proof-site-case-studies"');
      expect(html).toContain("Intake triage");
      expect(html).toContain("Sample data");
      // The before -> now rows are private in every style.
      expect(html).not.toContain("Built the weekly staffing grid");
    }
  });

  test("translations are never on the page, even when an older design asked to show them", () => {
    const html = renderToStaticMarkup(
      createElement(ProofSitePage, { data: baseData, variant: "public", footerNote: "F", website: { theme: "studio-dark", showTranslations: true } }),
    );
    expect(html).not.toContain("Built the weekly staffing grid");
    expect(html).not.toContain("Designs AI-assisted scheduling checks");
  });

  test("style switcher renders six radio options when enabled", () => {
    const html = renderToStaticMarkup(
      createElement(ProofSitePage, { data: baseData, variant: "example", footerNote: "F", website: { style: "ledger" }, themeSwitcher: true }),
    );
    expect(html).toContain('data-testid="proof-theme-switcher"');
    expect(html).toContain('role="radiogroup"');
    expect(html.match(/role="radio"/g)).toHaveLength(6);
    expect(html).toContain('data-site-style="ledger"');
  });
});

describe("builder UI shells (SSR)", () => {
  test("WebsiteBuilder renders the style picker, hero fields, case studies, section toggles, device preview and publish", () => {
    const html = renderToStaticMarkup(
      createElement(WebsiteBuilder, {
        initialConfig: DEMO_PROOF_WEBSITE_CONFIG,
        saved: true,
        pageData: baseData,
        publicPath: "/u/riley-park",
        publicDomainUrl: "https://riley-park.myaiskilltutor.app",
        pageLive: true,
      }),
    );
    expect(html).toContain('data-testid="website-builder"');
    expect(html).toContain('aria-label="Website builder"');
    expect(html).toContain('href="#site-preview"');
    expect(html).toContain('id="site-preview"');
    expect(html).toContain('href="#site-edit"');
    expect(html).toContain('id="site-edit"');
    for (const style of ["plain", "ledger", "night", "signal", "grid", "studio"]) expect(html).toContain(`data-testid="site-style-${style}"`);
    for (const accent of ["green", "blue", "violet", "red", "amber", "slate"]) expect(html).toContain(`data-testid="site-accent-${accent}"`);
    // The demo uses the Studio design with a blue accent.
    expect(html).toMatch(/data-testid="site-style-studio" data-selected="true"/);
    expect(html).not.toContain('data-testid="website-section-translations"');
    expect(html).toContain('data-testid="website-hero-headline"');
    expect(html).toContain('data-testid="website-target-title"');
    expect(html).toContain('data-testid="website-story"');
    expect(html.match(/data-testid="website-case-study"/g)).toHaveLength(3);
    expect(html).toContain('data-testid="website-add-case"');
    expect(html).toContain('data-testid="website-section-sandbox"');
    expect(html).toContain("Desktop 1200px");
    expect(html).toContain("Mobile 390px");
    expect(html).toContain('data-testid="website-preview"');
    expect(html).toContain("riley-park.myaiskilltutor.app");
    expect(html).toContain('data-testid="website-publish"');
    expect(html).not.toContain("<form");
    expect(html).not.toMatch(/Miguel\s+Sanchez/i);
  });

  test("ProofTabs renders an accessible tablist and keeps every panel in the HTML", () => {
    const html = renderToStaticMarkup(
      createElement(ProofTabs, {
        ariaLabel: "Builders",
        tabs: [
          { id: "one", label: "One", content: createElement("p", null, "first panel") },
          { id: "two", label: "Two", caption: "cap", content: createElement("p", null, "second panel") },
        ],
      }),
    );
    expect(html).toContain('role="tablist"');
    expect(html.match(/role="tab"/g)).toHaveLength(2);
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain("first panel");
    expect(html).toContain("second panel");
    expect(html).toMatch(/hidden=""[^>]*data-testid="proof-tab-panel-two"|data-testid="proof-tab-panel-two"[^>]*hidden/);
  });
});

describe("/u/[handle] uses the saved website design", () => {
  test("learner with a live proof site: themed page with case studies and target-title override", async () => {
    seedLearner();
    await upsertProofSite({
      learnerProfileId: "learner-web-1",
      careerMapId: null,
      newTitle: "AI Operations Analyst",
      previousRole: "Clinic Operations Manager, 2016 to 2025",
      tagline: "I ran clinic schedules for nine years.",
      bio: "Nine years of clinic operations.",
      translations: [{ before: "Built the weekly staffing grid", now: "Designs scheduling checks" }],
      contactEmail: null,
      linkedinUrl: null,
    });
    await recordProofSitePublished({ learnerProfileId: "learner-web-1", handle: "riley-park" });
    await saveProofWebsiteConfig({
      learnerProfileId: "learner-web-1",
      config: {
        theme: "studio-dark",
        heroHeadline: "Clinic ops, rebuilt as AI workflows",
        targetTitle: "Clinical AI Operations Lead",
        caseStudies: [{ title: "Intake triage", context: "Paper intake", outcome: "Same-day follow-up" }],
      },
    });
    const html = await render("riley-park");
    expect(html).toContain('data-site-style="night"');
    expect(html).toContain("Clinic ops, rebuilt as AI workflows");
    expect(html).not.toContain("Built the weekly staffing grid");
    expect(html).not.toContain("Designs scheduling checks");
    expect(html).toContain("Clinical AI Operations Lead");
    expect(html).toContain("Intake triage");
    expect(html).toContain('"jobTitle":"Clinical AI Operations Lead"');
    const metadata = await generateMetadata({ params: Promise.resolve({ handle: "riley-park" }) });
    expect(String(metadata.title)).toContain("Clinical AI Operations Lead");
  });

  test("published learner with a design but no proof site gets the designed page from their profile", async () => {
    seedLearner();
    await saveProofWebsiteConfig({
      learnerProfileId: "learner-web-1",
      config: { theme: "executive-clean", heroHeadline: "Ops leader turned AI workflow builder", story: "My own story, from the builder." },
    });
    const html = await render("riley-park");
    expect(html).toContain('data-testid="proof-site-page"');
    expect(html).toContain('data-site-style="plain"');
    expect(html).toContain("Ops leader turned AI workflow builder");
    expect(html).toContain("My own story, from the builder.");
    expect(html).toContain("&gt;Riley Park&lt;/h1&gt;".replace(/&gt;|&lt;/g, (m) => (m === "&gt;" ? ">" : "<")));
    const metadata = await generateMetadata({ params: Promise.resolve({ handle: "riley-park" }) });
    expect(String(metadata.description)).toContain("Ops leader turned AI workflow builder");
  });

  test("an unpublished learner's design is never public, and metadata never leaks the draft", async () => {
    seedLearner({ published: false });
    await saveProofWebsiteConfig({ learnerProfileId: "learner-web-1", config: { theme: "studio-dark", heroHeadline: "Secret draft headline" } });
    await expect(render("riley-park")).rejects.toThrow();
    const metadata = await generateMetadata({ params: Promise.resolve({ handle: "riley-park" }) });
    expect(JSON.stringify(metadata)).not.toContain("Secret draft headline");
  });

  test("the owner previews their unpublished design", async () => {
    seedLearner({ published: false });
    mocks.getAuthSeed.mockResolvedValue({ userId: "learner-web-1" });
    await saveProofWebsiteConfig({ learnerProfileId: "learner-web-1", config: { theme: "studio-dark", heroHeadline: "Owner-only preview headline" } });
    const html = await render("riley-park");
    expect(html).toContain('data-variant="preview"');
    expect(html).toContain("Owner-only preview headline");
    expect(html).not.toContain("application/ld+json");
  });
});

import { isPublicBuildLogEntry, publicBuildLogEntries } from "@/lib/proof/public-build-log";
import PublicProjectPage from "@/app/u/[handle]/projects/[projectSlug]/page";
import { createProject } from "@aitutor/shared";
import { saveProofToolConfig, resetProofToolStoreForTests } from "@/components/proof/proof-tool-store";
import { GET as getProfileOg } from "@/app/api/og/profile/[handle]/route";

describe("/u/demo upgraded showcase & auditor P1 hardenings", () => {
  test("/u/demo renders theme switcher, 3 case studies, tabbed Workbench + Sandbox App, and verified badges without linkedin.com", async () => {
    const html = await render("demo");
    expect(html).toContain('data-testid="proof-theme-switcher"');
    for (const style of ["plain", "ledger", "night", "signal", "grid", "studio"]) {
      expect(html).toContain(`data-testid="proof-theme-option-${style}"`);
    }
    expect(html).toContain('data-testid="proof-site-case-studies"');
    expect(html).toContain("Monday ops-log triage, rebuilt");
    expect(html).toContain('data-testid="proof-showcase-tabs"');
    expect(html).toContain('data-testid="proof-tab-workbench"');
    expect(html).toContain('data-testid="proof-tab-sandbox-app"');
    expect(html).toContain('data-testid="interactive-proof-tool"');
    expect(html).toContain('data-testid="table-swipe-hint"');
    expect(html).toContain('data-testid="proof-sandbox-section"');
    expect(html).toContain('sandbox="allow-scripts"');
    expect(html).toContain('data-testid="verified-badges-strip"');
    expect(html).not.toContain("linkedin.com");
    expect(html).not.toMatch(/Miguel\s+Sanchez/i);
  });

  test("publicBuildLogEntries strips private chat messages and errors while preserving shipped work", async () => {
    const entries = [
      { id: "1", projectId: "p", userId: "u", level: "info" as const, message: "User message: my salary is $95k and my boss is Mark", createdAt: "2026-12-01T00:00:00Z" },
      { id: "2", projectId: "p", userId: "u", level: "info" as const, message: "Tutor session message: confidential clinic notes", createdAt: "2026-12-01T00:01:00Z", metadata: { tutorSessionId: "s1" } },
      { id: "3", projectId: "p", userId: "u", level: "success" as const, message: "My AI Skill Tutor reply generated for: my salary", createdAt: "2026-12-01T00:02:00Z", metadata: { streamed: true } },
      { id: "4", projectId: "p", userId: "u", level: "error" as const, message: "My AI Skill Tutor response failed: TIMEOUT", createdAt: "2026-12-01T00:03:00Z" },
      { id: "5", projectId: "p", userId: "u", level: "success" as const, message: "Shipped Pareto triage CSV workbook v1", createdAt: "2026-12-01T00:04:00Z" },
    ];
    expect(entries.map((e) => isPublicBuildLogEntry(e))).toEqual([false, false, false, false, true]);
    expect(publicBuildLogEntries(entries).map((e) => e.id)).toEqual(["5"]);

    // End-to-end check on /u/[handle]/projects/[projectSlug]
    seedLearner({ id: "learner-log-1", handle: "sam-rivera" });
    const project = createProject({
      userId: "learner-log-1",
      slug: "clinic-triage",
      title: "Clinic Triage Workflow",
      description: "Automated triage sheet.",
    });
    project.buildLog.push(
      { id: "log-1", projectId: project.id, userId: "learner-log-1", level: "info", message: "User message: secret personal note", createdAt: "2026-12-01T00:00:00Z" },
      { id: "log-2", projectId: project.id, userId: "learner-log-1", level: "info", message: "Tutor session message: secret session text", createdAt: "2026-12-01T00:01:00Z", metadata: { tutorSessionId: "sess-1" } },
      { id: "log-3", projectId: project.id, userId: "learner-log-1", level: "success", message: "Published triage rubric artifact", createdAt: "2026-12-01T00:02:00Z" },
    );

    const projectEl = await PublicProjectPage({ params: Promise.resolve({ handle: "sam-rivera", projectSlug: "clinic-triage" }) });
    const html = renderToStaticMarkup(projectEl);
    expect(html).toContain("Published triage rubric artifact");
    expect(html).not.toContain("secret personal note");
    expect(html).not.toContain("secret session text");
  });

  test("unconditional verified check and Platform Verified OG label are removed until earned", async () => {
    seedLearner({ id: "learner-unverified", handle: "morgan-unverified" });
    const unverifiedHtml = await render("morgan-unverified");
    expect(unverifiedHtml).not.toContain('data-testid="profile-verified-check"');

    const ogRes = await getProfileOg(new Request("http://localhost/api/og/profile/morgan-unverified"), {
      params: Promise.resolve({ handle: "morgan-unverified" }),
    });
    const ogSvg = await ogRes.text();
    expect(ogSvg).toContain("Public proof profile");
    expect(ogSvg).not.toContain("Platform Verified");
  });

  test("saved InteractiveProofTool attributes template honestly instead of claiming Built by learner", async () => {
    resetProofToolStoreForTests();
    seedLearner({ id: "learner-tool-1", handle: "taylor-tool" });
    await upsertProofSite({
      learnerProfileId: "learner-tool-1",
      careerMapId: null,
      newTitle: "AI Operations Specialist",
      previousRole: "Store Manager",
      tagline: "Rebuilding store ops with human-in-the-loop workflows.",
      bio: "Eight years running regional retail operations.",
      translations: [{ before: "Weekly spreadsheet audits", now: "Automated Pareto triage" }],
      contactEmail: null,
      linkedinUrl: null,
    });
    await recordProofSitePublished({ learnerProfileId: "learner-tool-1", handle: "taylor-tool" });
    await saveProofToolConfig({
      learnerProfileId: "learner-tool-1",
      config: { templateId: "ops-triage-analyzer", title: "Store Triage Desk" },
    });

    const html = await render("taylor-tool");
    expect(html).toContain("Configured by Riley Park · My AI Skill Tutor template");
    expect(html).not.toContain("Built by Riley Park");
  });
});
