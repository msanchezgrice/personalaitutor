import { describe, expect, test, vi } from "vitest";
import React, { createElement } from "react";

// Foundation components (components/remap/*) rely on the automatic JSX runtime;
// vitest compiles JSX with the classic runtime, so React has to be global here.
(globalThis as { React?: typeof React }).React = React;
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import {
  CAREER_MAP_VISITOR_PROOF_PLAN,
  EXAMPLE_CAREER_MAP,
  getCareerMapTitle,
  VOICE_MODEL_METHOD_LABEL,
  type CareerMap,
} from "@aitutor/shared";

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
  CAREER_MAP_OFFER_NAME,
  CAREER_MAP_OFFER_PRICE_SENTENCE,
  CAREER_MAP_VISITOR_FROM_LABEL,
  CAREER_MAP_VISITOR_PROOF_HEADING,
  CareerMapResult,
  resolveCareerMap,
} from "../../apps/web/components/career-map/career-map-result";
import { careerMapEvidenceLabel } from "../../apps/web/components/career-map/input-helpers";
import { LANDING_PRICING } from "../../apps/web/components/landing/landing-content";
import { CAREER_MAP_SIGNED_IN_HREF, careerMapSignupHref } from "../../apps/web/lib/career-map/constants";

const CAREER_MAP_SIGNUP_HREF = careerMapSignupHref();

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

    // The route is long on mobile. Each jump link must land on a visible section.
    expect(html).toContain('aria-label="Explore your map"');
    for (const section of ["roles", "translations", "skills", "proof"]) {
      expect(html).toContain(`href="#career-map-${section}"`);
      expect(html).toContain(`id="career-map-${section}"`);
    }
    // Title block
    expect(html).toContain("Career map for Maya Ortiz · drawn from what you wrote");
    expect(html).toContain("Your top match: ");
    expect(html).toContain("Marketing Manager");
    expect(html).toContain(EXAMPLE_CAREER_MAP.primary.summary);
    expect(html).toContain("Strong fit");
    expect(html).toContain("Backed by 2 lines of what you wrote");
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
    expect(html).toContain("“Becomes” for what to practice");
    expect(html).not.toContain("AI-era skill");
    expect(html).toContain("a skill you could develop");
    expect(html).not.toContain("not a claim that");
    expect(html).toContain("From what you wrote");
    for (const row of EXAMPLE_CAREER_MAP.translations) {
      expect(html).toContain(`“${row.evidence}”`);
      expect(html).toContain(row.now);
      expect(html).toContain(row.explanation);
    }

    // Alternates from the catalog (4 matched job titles: 1 primary + 3 alternates),
    // each headed by the title as employers post it (2026-12-10).
    expect(html).toContain("Your 4 matched job titles");
    expect(html).not.toContain("AI-era roles");
    expect(html).toContain("Lifecycle Marketing Manager");
    expect(html).toContain("Product Marketing Manager");
    expect(html).toContain("Performance Marketing Manager");
    expect(html).toContain("What counted from what you wrote");
    expect(html).not.toContain("Suggested job searches");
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
    expect(html).toContain(`Get the ${CAREER_MAP_OFFER_NAME} — $99`);
    expect(html).toContain(CAREER_MAP_OFFER_PRICE_SENTENCE);
    expect(html).toContain(`href="${escapeHref(CAREER_MAP_SIGNUP_HREF)}"`);
    expect(html).not.toContain("/u/[handle]");
    expect(html).not.toContain("/verify/[id]");
    expect(html).not.toContain("Model Lab");
    expect(html).not.toContain("voice model");
    expect(html).not.toContain("BLS OEWS");

    // Save + share + disclaimer (strict two-step #save: email alone first, no combined card button)
    expect(html).toContain("Keep this map for Product Marketing Manager");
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

  test("an owner's claim goes into the sign-up link; a visitor's links never carry one", () => {
    const ownerHtml = render({ claim: "payload.sig" });
    expect(ownerHtml).toContain(`href="${escapeHref(careerMapSignupHref("payload.sig"))}"`);
    expect(careerMapSignupHref("payload.sig")).toBe("/sign-up?redirect_url=%2Fapi%2Fcareer-map%2Fclaim%3Fclaim%3Dpayload.sig&from=map");
    const visitorHtml = render({ claim: "payload.sig", viewer: "visitor" });
    expect(visitorHtml).not.toContain("payload.sig");
  });

  test("signed-in viewers get the Proof Studio href and no email form", () => {
    const html = render({ signedIn: true });
    expect(html).not.toContain("Send my Career Map");
    expect(html).toContain(`href="${CAREER_MAP_SIGNED_IN_HREF}"`);
    expect(html).not.toContain(escapeHref(CAREER_MAP_SIGNUP_HREF));
    expect(html).toContain("Open Proof Studio");
    expect(html).toContain("require a paid plan");
    expect(html).not.toContain("Career Builder");
  });

  test("only an uploaded file is called a résumé; pasted and typed text is what you wrote", () => {
    const anonymous = { ...EXAMPLE_CAREER_MAP, person: { ...EXAMPLE_CAREER_MAP.person, displayName: null } };
    for (const source of ["describe", "paste"] as const) {
      const html = render({ source, map: anonymous });
      expect(html).toContain("Your career map · drawn from what you wrote");
      expect(html).toContain("Backed by 2 lines of what you wrote");
      expect(html).toContain("Each row pairs a line from what you wrote with a skill you could develop.");
      expect(html).toContain("From what you wrote");
      expect(html).toContain("What you wrote doesn&#x27;t show yet");
      expect(html).not.toMatch(/drawn from your résumé|lines of your résumé|From your résumé|résumé doesn/);
    }
    const upload = render({ source: "upload", map: anonymous });
    expect(upload).toContain("Your career map · drawn from your résumé");
    expect(upload).toContain("Backed by 2 lines of your résumé");
    expect(upload).toContain("Each row pairs a line from your résumé with a skill you could develop.");
    expect(upload).toContain("From your résumé");
    expect(upload).toContain("What your résumé doesn&#x27;t show yet");
  });

  test("the keep-this-map form confirms no outside contact lookups and links to privacy", () => {
    const html = render();
    expect(html).toContain("no outside contact lookups run");
    expect(html).toMatch(/<a href="\/privacy#career-map"[^>]*>\s*Privacy Policy\s*<\/a>/);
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

  test("the 'Backed by' count is the number of quotes listed in the top-match card", () => {
    const countIn = (html: string) => Number(html.match(/Backed by (\d+) lines? of/)?.[1]);
    const listedQuotes = (html: string) => {
      const start = html.indexOf('data-testid="career-map-what-counted-primary"');
      const list = html.slice(start, html.indexOf("</ul>", start));
      return (list.match(/<li>/g) ?? []).length;
    };
    // EXAMPLE_CAREER_MAP has 4 translation rows but quotes 2 lines on the top match.
    const html = render();
    expect(EXAMPLE_CAREER_MAP.translations.length).not.toBe(EXAMPLE_CAREER_MAP.primary.whatCounted?.length);
    expect(countIn(html)).toBe(listedQuotes(html));
    expect(countIn(html)).toBe(2);

    const one: CareerMap = { ...EXAMPLE_CAREER_MAP, primary: { ...EXAMPLE_CAREER_MAP.primary, whatCounted: ["Planned 4 global game launches"] } };
    const oneHtml = render({ map: one });
    expect(oneHtml).toContain("Backed by 1 line of what you wrote");
    expect(listedQuotes(oneHtml)).toBe(1);

    // Older maps without whatCounted list the translation quotes instead, and the count follows.
    const legacy: CareerMap = { ...EXAMPLE_CAREER_MAP, primary: { ...EXAMPLE_CAREER_MAP.primary, whatCounted: undefined } };
    const legacyHtml = render({ map: legacy });
    expect(countIn(legacyHtml)).toBe(listedQuotes(legacyHtml));
  });

  test("careerMapEvidenceLabel handles zero, one and many, and ignores repeated quotes", () => {
    expect(careerMapEvidenceLabel([], "what you wrote")).toBeNull();
    expect(careerMapEvidenceLabel(["  "], "what you wrote")).toBeNull();
    expect(careerMapEvidenceLabel(["Ran launches"], "your résumé")).toBe("Backed by 1 line of your résumé");
    expect(careerMapEvidenceLabel(["Ran launches", "Wrote emails", "Ran launches"], "what you wrote")).toBe("Backed by 2 lines of what you wrote");
  });

  test("the top-match card does not repeat the header summary; it shows what counted, what is missing and the next step", () => {
    const html = render();
    expect(html.split(EXAMPLE_CAREER_MAP.primary.summary.replace(/'/g, "&#x27;")).length - 1).toBe(1);
    const start = html.indexOf('data-testid="career-map-primary-card"');
    const card = html.slice(start, html.indexOf("</article>", start));
    expect(card).not.toContain(EXAMPLE_CAREER_MAP.primary.summary.replace(/'/g, "&#x27;"));
    expect(card).toContain("What counted from what you wrote");
    expect(card).toContain('data-testid="career-map-primary-missing"');
    expect(card).toContain(EXAMPLE_CAREER_MAP.gaps[0].gap.replace(/'/g, "&#x27;"));
    expect(card).toContain('data-testid="career-map-primary-next-step"');
    expect(card).toContain(EXAMPLE_CAREER_MAP.gaps[0].closeWith.replace(/'/g, "&#x27;"));
  });

  test("the offer has one name and one price sentence on the result page", () => {
    expect(CAREER_MAP_OFFER_NAME).toBe(LANDING_PRICING.paid.title);
    const html = render({ hasEmail: true });
    const text = html.replace(/<[^>]+>/g, " ");
    for (const stale of ["Start building", "Get 90-Day Access", "90-Day Pass", "Prefer monthly?"]) {
      expect(text).not.toContain(stale);
    }
    expect(html).toContain(CAREER_MAP_OFFER_PRICE_SENTENCE);
    expect(CAREER_MAP_OFFER_PRICE_SENTENCE).toMatch(/\$99/);
    expect(CAREER_MAP_OFFER_PRICE_SENTENCE).toMatch(/\$49\.99/);
    expect(CAREER_MAP_OFFER_PRICE_SENTENCE).toMatch(/\.$/);
    // Only the optional proof plan is paid.
    for (const testId of ["career-map-cta-header", "career-map-cta-verdict", "career-map-cta-proof", "career-map-mobile-pass"]) {
      const at = html.indexOf(`data-testid="${testId}"`);
      expect(at).toBeGreaterThan(-1);
      const tagStart = html.lastIndexOf("<a", at);
      const label = html.slice(html.indexOf(">", at) + 1, html.indexOf("</a>", at));
      expect(tagStart).toBeGreaterThan(-1);
      if(testId==="career-map-cta-proof") expect(label).toContain(CAREER_MAP_OFFER_NAME);
      else expect(label).toMatch(/Try a (free|90-second) task/);
    }
  });

  test("the mobile purchase bar starts hidden and is revealed by the scroll watcher", () => {
    const html = render();
    const at = html.indexOf('data-testid="career-map-mobile-bar"');
    const tag = html.slice(html.lastIndexOf("<div", at), html.indexOf(">", at));
    expect(tag).toContain('data-visible="false"');
    expect(html).toContain('data-sticky-reveal-after="career-map-primary-card"');
  });
});

describe("career map catalog lookups", () => {
  test("resolveCareerMap reads titles and the line from the catalog", () => {
    const resolved = resolveCareerMap(EXAMPLE_CAREER_MAP);
    expect(resolved?.primary.familyId).toBe("product-marketing-manager");
    expect(resolved?.primary.postedTitle).toBe("Product Marketing Manager");
    expect(resolved?.primary.title).toBe(getCareerMapTitle("product-marketing-manager")?.title);
    expect(resolved?.line.label).toBe("Growth");
    expect(resolved?.alternates.map((entry) => entry.role.title)).toEqual([
      "Marketing Operations Manager",
      "Marketing Manager",
      "Digital Marketing Manager",
    ]);
    expect(resolved?.alternates.map((entry) => entry.role.postedTitle)).toEqual([
      "Lifecycle Marketing Manager",
      "Marketing Manager",
      "Performance Marketing Manager",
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

  test("a visitor on a shared link never sees the previous job title; the owner does", () => {
    // Distinctive values so a substring check means something; the posted title does not contain them.
    const PREVIOUS_TITLE = "Zephyrine Ledger Wrangler";
    const map: CareerMap = { ...EXAMPLE_CAREER_MAP, person: { ...EXAMPLE_CAREER_MAP.person, previousTitle: PREVIOUS_TITLE } };
    const posted = resolveCareerMap(map)!.primary.postedTitle;
    expect(posted).not.toContain(PREVIOUS_TITLE);

    const visitor = render({ map, viewer: "visitor" });
    expect(visitor).not.toContain('href="#career-map-translations"');
    expect(visitor).not.toContain(PREVIOUS_TITLE);
    expect(visitor).not.toContain("Zephyrine");
    expect(visitor).toContain(CAREER_MAP_VISITOR_FROM_LABEL);
    // The drawing's accessible description uses the neutral label and names no field.
    expect(visitor).not.toContain("Game Studio");
    expect(visitor).toContain(`aria-label="Route map. From ${CAREER_MAP_VISITOR_FROM_LABEL}, a blue route crosses to ${posted} on the blue `);
    expect(visitor).toContain(posted);

    const owner = render({ map, viewer: "owner" });
    expect(owner).toContain(PREVIOUS_TITLE);
    expect(owner).toContain(`aria-label="Route map. From ${PREVIOUS_TITLE} on the grey Game Studio line`);
    expect(owner).not.toContain(CAREER_MAP_VISITOR_FROM_LABEL);
  });

  test("a visitor still sees the quotes, gaps and the general plan, but not the translation rows", () => {
    const visitor = render({ viewer: "visitor" });
    for (const row of EXAMPLE_CAREER_MAP.translations) expect(visitor).not.toContain(row.now);
    for (const quote of EXAMPLE_CAREER_MAP.primary.whatCounted ?? []) expect(visitor).toContain(quote);
    for (const gap of EXAMPLE_CAREER_MAP.gaps) expect(visitor).toContain(gap.closeWith);
    expect(visitor).not.toContain(EXAMPLE_CAREER_MAP.proofPlan.buildLog.summary);
    expect(visitor).toContain(CAREER_MAP_VISITOR_PROOF_PLAN.buildLog.summary);
  });

  describe("private translation rows and previous field", () => {
    // Every string below is distinctive and appears nowhere else in the fixture,
    // so a substring check on the rendered page means something.
    const PREVIOUS_FIELD = "Construction Supply Distribution";
    const ROWS = [
      {
        before: "Quorvex pallet tally upkeep",
        evidence: "Kept the Quorvex pallet tally current every week",
        now: "Maintaining Brindlefax inventory records",
        explanation: "Postings call the Quorvex tally a Brindlefax inventory record; the weekly upkeep carries over.",
        postedAs: "Brindlefax stock reconciliation",
        expectedTool: "Ostrimark WMS",
      },
      {
        before: "Morning Thessaly dispatching",
        evidence: "Took the Thessaly yard dispatch calls each morning",
        now: "Coordinating Vandrel delivery schedules",
        explanation: "Dispatch calls are what postings now file under Vandrel delivery scheduling.",
      },
    ];
    const HEADING = "What you did, translated";
    const secretMap = (whatCounted: string[]): CareerMap => ({
      ...EXAMPLE_CAREER_MAP,
      person: { ...EXAMPLE_CAREER_MAP.person, previousField: PREVIOUS_FIELD },
      primary: { ...EXAMPLE_CAREER_MAP.primary, whatCounted },
      translations: ROWS,
    });
    const rowTexts = (row: (typeof ROWS)[number]) =>
      [row.before, row.now, row.explanation, row.postedAs, row.expectedTool].filter((text): text is string => Boolean(text));

    test("the fixture strings appear nowhere else in the map", () => {
      const rest = JSON.stringify({ ...secretMap([]), translations: [], person: { ...EXAMPLE_CAREER_MAP.person } });
      for (const row of ROWS) for (const text of [...rowTexts(row), row.evidence]) expect(rest).not.toContain(text);
      for (const word of ["Quorvex", "Brindlefax", "Thessaly", "Vandrel", "Ostrimark", "Construction"]) expect(rest).not.toContain(word);
    });

    test("a visitor sees no translation row, no translated-section heading and not the previous field", () => {
      const visitor = render({ map: secretMap(["Ran paid campaigns on 6 ad networks"]), viewer: "visitor" });
      for (const row of ROWS) {
        for (const text of [...rowTexts(row), row.evidence]) expect(visitor).not.toContain(text);
      }
      for (const word of ["Quorvex", "Brindlefax", "Thessaly", "Vandrel", "Ostrimark"]) expect(visitor).not.toContain(word);
      expect(visitor).not.toContain(HEADING);
      expect(visitor).not.toContain("career-map-translations");
      expect(visitor).not.toContain(">Becomes<");
      expect(visitor).not.toContain("Some lines below show what that task is called");
      expect(visitor).not.toContain("resume-update");
      expect(visitor).not.toContain(PREVIOUS_FIELD);
      expect(visitor).not.toContain("Construction");
      expect(visitor).not.toContain("You were here ·");
      expect(visitor).not.toContain(" · <");
      // What stays: the quotes, gaps, plan and both drawings.
      expect(visitor).toContain("Ran paid campaigns on 6 ad networks");
      expect(visitor).toContain(EXAMPLE_CAREER_MAP.gaps[0].gap);
      expect(visitor).toContain(CAREER_MAP_VISITOR_PROOF_HEADING);
      expect(visitor).toContain("rm-routemap--wide");
      expect(visitor).toContain("rm-routemap--tall");
      expect(visitor).toContain(">You were here<");
    });

    test("with no whatCounted, the visitor's fallback prints only the quoted résumé lines", () => {
      const visitor = render({ map: secretMap([]), viewer: "visitor" });
      for (const row of ROWS) {
        expect(visitor).toContain(`<li>“${row.evidence}”</li>`);
        for (const text of rowTexts(row)) expect(visitor).not.toContain(text);
      }
      expect(visitor).not.toContain(HEADING);
    });

    test("the owner still sees every translation row, the heading and the previous field", () => {
      const owner = render({ map: secretMap(["Ran paid campaigns on 6 ad networks"]), viewer: "owner" });
      expect(owner).toContain(HEADING);
      expect(owner).toContain('data-testid="career-map-translations"');
      for (const row of ROWS) {
        expect(owner).toContain(row.evidence);
        expect(owner).toContain(row.now);
        expect(owner).toContain(row.explanation);
      }
      expect(owner).toContain("Brindlefax stock reconciliation");
      expect(owner).toContain("Ostrimark WMS");
      expect(owner).toContain(`You were here · ${PREVIOUS_FIELD}`.length <= 34 ? `You were here · ${PREVIOUS_FIELD}` : PREVIOUS_FIELD);
      expect(owner).toContain(`on the grey ${PREVIOUS_FIELD} line`);
      expect((owner.match(new RegExp(PREVIOUS_FIELD, "g")) ?? []).length).toBeGreaterThanOrEqual(4); // badge + phone label + two descriptions
    });
  });
});

describe("private proof plan", () => {
  // Distinctive strings in every proofPlan field, found nowhere else in the fixture.
  const PLAN: CareerMap["proofPlan"] = {
    site: {
      headline: "Zelphor freight desk lead for Quintavo shippers",
      summary: "Your page will show the Zelphor-to-Quintavo route and the Marbleck work behind it.",
    },
    model: {
      name: "zelphor-dispatch-voice",
      sampleType: "Grevillon manifest notes",
      summary: "Paste 10 or more Grevillon manifest notes from the Zelphor desk.",
    },
    buildLog: {
      firstPostTitle: "I rebuilt the Quintavo bill-of-lading check as one Torrisk workflow",
      summary: "Your first post: the Torrisk flow, what broke and the Marbleck gap it closes.",
    },
  };
  const VALUES = [
    PLAN.site.headline,
    PLAN.site.summary,
    PLAN.model.name,
    PLAN.model.sampleType,
    PLAN.model.summary,
    PLAN.buildLog.firstPostTitle,
    PLAN.buildLog.summary,
  ];
  const WORDS = ["Zelphor", "Quintavo", "Marbleck", "Grevillon", "Torrisk"];
  const planMap: CareerMap = { ...EXAMPLE_CAREER_MAP, proofPlan: PLAN };
  const proofSection = (html: string) => {
    const start = html.indexOf('aria-labelledby="career-map-proof"');
    const end = html.indexOf("</section>", start);
    expect(start).toBeGreaterThan(-1);
    return html.slice(start, end);
  };

  test("the fixture strings appear nowhere else in the map", () => {
    const rest = JSON.stringify({ ...planMap, proofPlan: null });
    for (const word of WORDS) expect(rest).not.toContain(word);
  });

  test("a visitor sees the general plan with three tool cards and none of the person's plan", () => {
    for (const modelLabIntent of [false, true]) {
      const visitor = render({ map: planMap, viewer: "visitor", modelLabIntent });
      for (const value of VALUES) expect(visitor).not.toContain(value.replace(/'/g, "&#x27;"));
      for (const word of WORDS) expect(visitor).not.toContain(word);
      const section = proofSection(visitor);
      expect(section).toContain(CAREER_MAP_VISITOR_PROOF_HEADING);
      expect(section).not.toContain("Your live proof");
      expect(section).toContain("1. Public portfolio site &amp; interactive live tool");
      expect(section).toContain("2. Custom AI writing &amp; workflow style");
      expect(section).toContain("3. Build log");
      expect(section).toContain("4. Verified skill badge");
      expect(section).toContain(CAREER_MAP_VISITOR_PROOF_PLAN.site.headline);
      expect(section).toContain(CAREER_MAP_VISITOR_PROOF_PLAN.site.summary);
      expect(section).toContain("A voice model, tuned on your own writing");
      expect(section).toContain(CAREER_MAP_VISITOR_PROOF_PLAN.model.summary);
      expect(section).toContain(`>${CAREER_MAP_VISITOR_PROOF_PLAN.buildLog.firstPostTitle}</h3>`);
      expect(section).toContain(CAREER_MAP_VISITOR_PROOF_PLAN.buildLog.summary);
      if (modelLabIntent) expect(section).toContain("Fine-tune a real open model on your own writing");
    }
  });

  test("the owner still sees every value of their own plan", () => {
    for (const modelLabIntent of [false, true]) {
      const owner = render({ map: planMap, viewer: "owner", modelLabIntent });
      for (const value of VALUES) expect(owner).toContain(value);
      expect(owner).toContain("Your live proof &amp; badge plan");
      expect(owner).toContain(`${PLAN.model.name}, tuned on your ${PLAN.model.sampleType}`);
      expect(owner).toContain(`“${PLAN.buildLog.firstPostTitle}”`);
      expect(owner).not.toContain(CAREER_MAP_VISITOR_PROOF_HEADING);
      expect(owner).not.toContain(CAREER_MAP_VISITOR_PROOF_PLAN.site.summary);
      if (modelLabIntent) expect(owner).toContain(`Fine-tune a real open model on your ${PLAN.model.sampleType}`);
    }
  });
});

describe("career map status states", () => {
  test("generating state explains the wait and shows staged steps while refreshing", () => {
    const html = renderToStaticMarkup(createElement(CareerMapGeneratingState));
    expect(html).toContain("Your map is still being drawn");
    expect(html).not.toContain("10 to 30 seconds");
    expect(html).toContain("checks again every few seconds");
    expect(html).toContain("Reading what you did, line by line…");
    expect(html).toContain("Matching posted job titles…");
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
