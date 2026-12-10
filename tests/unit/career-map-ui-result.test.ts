import { describe, expect, test, vi } from "vitest";
import React, { createElement } from "react";

// Foundation components (components/remap/*) rely on the automatic JSX runtime;
// vitest compiles JSX with the classic runtime, so React has to be global here.
(globalThis as { React?: typeof React }).React = React;
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { EXAMPLE_CAREER_MAP, getCareerMapTitle, VOICE_MODEL_METHOD_LABEL, type CareerMap } from "@aitutor/shared";

vi.mock("@/lib/analytics", () => ({
  captureAnalyticsEvent: vi.fn(),
  getOrCreateFunnelVisitorId: vi.fn(() => "visitor_test"),
}));

// Components resolve `next` from apps/web/node_modules, so mock that exact file.
vi.mock("../../apps/web/node_modules/next/navigation.js", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import {
  CAREER_MAP_DISCLAIMER,
  CareerMapFailedState,
  CareerMapGeneratingState,
  CareerMapNotFoundState,
  CareerMapResult,
  careerMapRouteLabel,
  resolveCareerMap,
} from "../../apps/web/components/career-map/career-map-result";
import { CAREER_MAP_SIGNED_IN_HREF, CAREER_MAP_SIGNUP_HREF } from "../../apps/web/lib/career-map/constants";

const escapeHref = (href: string) => href.replace(/&/g, "&amp;");

function render(overrides: Partial<Parameters<typeof CareerMapResult>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(CareerMapResult, {
      mapId: "map-1",
      token: "tok_abcdefghijklmnop",
      map: EXAMPLE_CAREER_MAP,
      source: "paste",
      hasEmail: false,
      signedIn: false,
      viewer: "owner",
      shareUrl: "https://www.myaiskilltutor.com/map/tok_abcdefghijklmnop",
      ...overrides,
    }),
  );
}

describe("career map result view", () => {
  test("renders every section of the design from EXAMPLE_CAREER_MAP", () => {
    const html = render();

    // Title block
    expect(html).toContain("Career map for Maya Ortiz · drawn from what you wrote");
    expect(html).toContain("Your top match: ");
    expect(html).toContain("Go-to-Market Engineer");
    expect(html).toContain(EXAMPLE_CAREER_MAP.primary.summary);
    expect(html).toContain("Strong fit");
    expect(html).toContain("Backed by 4 lines of what you wrote");
    expect(html).not.toContain("résumé doesn");

    // Route map (SVG with the old and new titles)
    expect(html).toContain("rm-routemap");
    expect(html).toContain("Senior Marketing Manager");
    expect(html).toContain("Game Studio");

    // Neighbours are not drawn on a person's map: a grey stop reads as their own history.
    for (const neighbor of EXAMPLE_CAREER_MAP.neighbors) expect(html).not.toContain(neighbor);

    // Translations: quote, "Becomes", explanation
    expect(html).toContain("What you did, translated");
    expect(html).toContain(">Becomes</span>");
    expect(html).not.toContain(">Now</span>");
    expect(html).toContain("“Becomes” is the AI-era skill that work can grow");
    expect(html).toContain("is the AI-era skill that work can grow");
    expect(html).toContain("not something you already do");
    expect(html).not.toContain("not a claim that");
    expect(html).toContain("From what you wrote");
    for (const row of EXAMPLE_CAREER_MAP.translations) {
      expect(html).toContain(`“${row.evidence}”`);
      expect(html).toContain(row.now);
      expect(html).toContain(row.explanation);
    }

    // Alternates from the catalog (4 matched AI-era roles total: 1 primary + 3 alternates)
    expect(html).toContain("Your 4 matched AI-era roles");
    expect(html).toContain("Lifecycle Automation Lead");
    expect(html).toContain("AI Content Strategist");
    expect(html).toContain("Conversation Designer");
    expect(html).toContain("What counted from what you wrote");
    expect(html).toContain("Suggested job searches");
    expect(html).toContain("https://www.linkedin.com/jobs/search/?keywords=");
    expect(html).toContain("https://www.indeed.com/jobs?q=");
    expect(html).toContain(EXAMPLE_CAREER_MAP.alternates[0].reason.replace(/'/g, "&#x27;"));

    // Gaps
    expect(html).toContain("What you wrote doesn&#x27;t show yet");
    for (const gap of EXAMPLE_CAREER_MAP.gaps) expect(html).toContain(gap.gap);

    // Proof plan + live demos + CTA (truthful live proof tools & verified skill badge, zero dev placeholders/jargon)
    expect(html).toContain("Your live proof &amp; badge plan");
    expect(html).toContain('href="/u/demo"');
    expect(html).toContain('href="/verify/demo-ai-workflow-ops"');
    expect(html).toContain("1. Public portfolio site &amp; interactive live tool");
    expect(html).toContain(EXAMPLE_CAREER_MAP.proofPlan.site.headline);
    expect(html).toContain("2. Custom AI writing &amp; workflow style");
    expect(html).toContain("maya-voice, tuned on your launch emails");
    expect(html).toContain(VOICE_MODEL_METHOD_LABEL.toLowerCase());
    expect(html).toContain("3. Build log");
    expect(html).toContain(EXAMPLE_CAREER_MAP.proofPlan.buildLog.firstPostTitle);
    expect(html).toContain("4. Verified skill badge");
    expect(html).toContain("Get 90-Day Access — $99");
    expect(html).toContain("$99 one-time for 90 days · no subscription · 7-day money-back guarantee. Prefer monthly? $49.99/mo with a 7-day trial.");
    expect(html).toContain(`href="${escapeHref(CAREER_MAP_SIGNUP_HREF)}"`);
    expect(html).not.toContain("/u/[handle]");
    expect(html).not.toContain("/verify/[id]");
    expect(html).not.toContain("Model Lab");
    expect(html).not.toContain("voice model");
    expect(html).not.toContain("BLS OEWS");

    // Save + share + disclaimer (strict two-step #save: email alone first, no combined card button)
    expect(html).toContain("Keep this map for Go-to-Market Engineer");
    expect(html).toContain("Send my Career Map");
    expect(html).not.toContain("Email my map + start my free 7 days");
    expect(html).toContain("Not ready yet? Email me my free map");
    expect(html).toContain('data-testid="career-map-email-form-proof"');
    expect(html).toContain('href="#save"');
    expect(html).toContain("Copy link");
    expect(html).toContain(CAREER_MAP_DISCLAIMER);
    expect(html).toContain("starting hypothesis");
    expect(html).toContain("not a hiring prediction");
    // Email save box and verdict $99 pass CTA sit directly under the top-match verdict BEFORE the route diagram
    expect(html.indexOf('id="save"')).toBeGreaterThan(html.indexOf("Your top match:"));
    expect(html.indexOf('id="save"')).toBeLessThan(html.indexOf("rm-routemap"));
    expect(html.indexOf('data-testid="career-map-verdict-pass-cta"')).toBeLessThan(html.indexOf("rm-routemap"));
    expect(html).toContain('data-testid="career-map-mobile-bar"');
    expect(html).toContain('data-testid="career-map-mobile-save"');
    expect(html).toContain('data-testid="career-map-mobile-pass"');

    const shortHintHtml = render({ isShortInput: true });
    expect(shortHintHtml).toContain('data-testid="career-map-short-input-hint"');
    expect(shortHintHtml).toContain("add more detail to sharpen your matches");
  });

  test("hides the email form when the map already has an email", () => {
    const html = render({ hasEmail: true });
    expect(html).not.toContain("Send my Career Map");
    expect(html).not.toContain('href="#save"');
    expect(html).toContain(CAREER_MAP_DISCLAIMER);
    expect(html).toContain('data-testid="career-map-cta-header"');
  });

  test("signed-in viewers get the Career Builder href and no email form", () => {
    const html = render({ signedIn: true });
    expect(html).not.toContain("Send my Career Map");
    expect(html).toContain(`href="${CAREER_MAP_SIGNED_IN_HREF}"`);
    expect(html).not.toContain(escapeHref(CAREER_MAP_SIGNUP_HREF));
    expect(html).toContain("Open Career Builder");
  });

  test("only an uploaded file is called a résumé; pasted and typed text is what you wrote", () => {
    const anonymous = { ...EXAMPLE_CAREER_MAP, person: { ...EXAMPLE_CAREER_MAP.person, displayName: null } };
    for (const source of ["describe", "paste"] as const) {
      const html = render({ source, map: anonymous });
      expect(html).toContain("Your career map · drawn from what you wrote");
      expect(html).toContain("Backed by 4 lines of what you wrote");
      expect(html).toContain("Each row starts with a line from what you wrote.");
      expect(html).toContain("From what you wrote");
      expect(html).toContain("What you wrote doesn&#x27;t show yet");
      expect(html).not.toMatch(/drawn from your résumé|lines of your résumé|From your résumé|résumé doesn/);
    }
    const upload = render({ source: "upload", map: anonymous });
    expect(upload).toContain("Your career map · drawn from your résumé");
    expect(upload).toContain("Backed by 4 lines of your résumé");
    expect(upload).toContain("Each row starts with a line from your résumé.");
    expect(upload).toContain("From your résumé");
    expect(upload).toContain("What your résumé doesn&#x27;t show yet");
  });

  test("the keep-this-map form confirms no outside contact lookups and links to privacy", () => {
    const html = render();
    expect(html).toContain("no outside contact lookups run");
    expect(html).toContain('<a href="/privacy#career-map">Privacy Policy</a>');
    expect(html).not.toContain("look up contact details");
    expect(html).toContain("Delete my map and résumé");
  });

  test("an unknown primary title renders the failed state instead of a broken map", () => {
    const broken: CareerMap = { ...EXAMPLE_CAREER_MAP, primary: { ...EXAMPLE_CAREER_MAP.primary, titleId: "not-a-title" } };
    const html = render({ map: broken });
    expect(html).toContain('data-testid="career-map-failed"');
    expect(html).not.toContain("Your new title");
  });

  test("never uses emoji", () => {
    expect(render()).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

describe("career map catalog lookups", () => {
  test("resolveCareerMap reads titles and the line from the catalog", () => {
    const resolved = resolveCareerMap(EXAMPLE_CAREER_MAP);
    expect(resolved?.primary).toEqual(getCareerMapTitle("gtm-engineer"));
    expect(resolved?.line.label).toBe("Growth");
    expect(resolved?.alternates.map((entry) => entry.title.title)).toEqual([
      "Lifecycle Automation Lead",
      "AI Content Strategist",
      "Conversation Designer",
    ]);
  });

  test("unknown alternates are dropped, unknown primary returns null", () => {
    const map: CareerMap = {
      ...EXAMPLE_CAREER_MAP,
      alternates: [{ titleId: "nope", reason: "x".repeat(20) }, EXAMPLE_CAREER_MAP.alternates[1]],
    };
    expect(resolveCareerMap(map)?.alternates).toHaveLength(1);
    expect(resolveCareerMap({ ...EXAMPLE_CAREER_MAP, primary: { ...EXAMPLE_CAREER_MAP.primary, titleId: "nope" } })).toBeNull();
  });

  test("route label uses a real arrow", () => {
    expect(careerMapRouteLabel(EXAMPLE_CAREER_MAP)).toBe("Senior Marketing Manager → Go-to-Market Engineer");
  });
});

describe("career map status states", () => {
  test("generating state explains the wait and shows staged steps while refreshing", () => {
    const html = renderToStaticMarkup(createElement(CareerMapGeneratingState));
    expect(html).toContain("Your map is still being drawn");
    expect(html).toContain("10 to 30 seconds");
    expect(html).toContain("checks again every few seconds");
    expect(html).toContain("Reading what you did, line by line…");
    expect(html).toContain("Mapping AI-era titles…");
    expect(html).toContain("Drafting your proof plan…");
  });

  test("failed state gives a human reason and a retry link to /map", () => {
    const html = renderToStaticMarkup(createElement(CareerMapFailedState, { reason: "CAREER_MAP_INVALID_OUTPUT:UNGROUNDED" }));
    expect(html).toContain("We couldn&#x27;t draw this map");
    expect(html).toContain("too few did");
    expect(html).toContain('href="/map"');
    expect(html).not.toContain("UNGROUNDED");
  });

  test("not-found state links to a new map", () => {
    const html = renderToStaticMarkup(createElement(CareerMapNotFoundState));
    expect(html).toContain("We couldn&#x27;t find that map");
    expect(html).toContain('href="/map"');
  });
});
