import { beforeEach, describe, expect, test, vi } from "vitest";
import React, { createElement } from "react";

// Foundation components (components/remap/*) rely on the automatic JSX runtime;
// vitest compiles JSX with the classic runtime, so React has to be global here.
(globalThis as { React?: typeof React }).React = React;
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { CAREER_MAP_VISITOR_PROOF_PLAN, EXAMPLE_CAREER_MAP, EXAMPLE_CAREER_MAP_INPUT, type CareerMapRecord } from "@aitutor/shared";
import { CAREER_MAP_VISITOR_PROOF_HEADING } from "../../apps/web/components/career-map/career-map-result";
import { MODEL_LAB_INTENT_COOKIE, MODEL_LAB_INTENT_VALUE } from "../../apps/web/lib/model-lab/intent";

const { mockFind, mockGetAuthSeed, mockCookieMap } = vi.hoisted(() => ({
  mockFind: vi.fn(),
  mockGetAuthSeed: vi.fn(),
  mockCookieMap: { current: {} as Record<string, string | null> },
}));

// Only the read is mocked: the page decides owner vs visitor with the real
// `isCareerMapBrowserOwner`, the same helper GET /api/career-map/[token] uses.
vi.mock("@/lib/career-map/store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../apps/web/lib/career-map/store")>()),
  findCareerMapByToken: mockFind,
}));
vi.mock("@/lib/auth", () => ({ getAuthSeed: mockGetAuthSeed }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = mockCookieMap.current[name];
      return value ? { value } : undefined;
    },
  }),
}));
// The page resolves `next` from apps/web/node_modules, so mock that exact file too.
vi.mock("../../apps/web/node_modules/next/headers.js", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = mockCookieMap.current[name];
      return value ? { value } : undefined;
    },
  }),
}));
// Components resolve `next` from apps/web/node_modules, so mock that exact file.
vi.mock("../../apps/web/node_modules/next/navigation.js", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/lib/analytics", () => ({
  captureAnalyticsEvent: vi.fn(),
  getOrCreateFunnelVisitorId: vi.fn(() => "visitor_test"),
}));

/** next/navigation notFound() digest (or the mocked message). */
const NOT_FOUND = /NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/;

const TOKEN = "tok_abcdefghijklmnopqrstuvwx";
/** Distinctive previous title and field: neither appears in the posted title "Marketing Manager". */
const PREVIOUS_TITLE = "Zephyrine Ledger Wrangler";
const PREVIOUS_FIELD = "Quillmoor Foundry";

function record(overrides: Partial<CareerMapRecord> = {}): CareerMapRecord {
  return {
    id: "map-1",
    token: TOKEN,
    status: "completed",
    source: "paste",
    inputText: EXAMPLE_CAREER_MAP_INPUT,
    map: EXAMPLE_CAREER_MAP,
    model: "test-model",
    failureReason: null,
    email: null,
    emailCapturedAt: null,
    mapEmailSentAt: null,
    learnerProfileId: null,
    linkedAt: null,
    visitorId: null,
    ipHash: null,
    createdAt: "2026-11-25T00:00:00.000Z",
    updatedAt: "2026-11-25T00:00:00.000Z",
    ...overrides,
  };
}

async function renderPage(token: string) {
  const { default: Page } = await import("../../apps/web/app/map/[token]/page");
  const element = await Page({ params: Promise.resolve({ token }) });
  return renderToStaticMarkup(createElement(() => element));
}

beforeEach(() => {
  mockFind.mockReset();
  mockGetAuthSeed.mockReset();
  mockGetAuthSeed.mockResolvedValue(null);
  mockCookieMap.current = {};
});

describe("/map/[token] page", () => {
  test("calls notFound for an unknown token", async () => {
    mockFind.mockResolvedValue(null);
    await expect(renderPage(TOKEN)).rejects.toThrow(NOT_FOUND);
    expect(mockFind).toHaveBeenCalledWith(TOKEN);
  });

  test("rejects malformed tokens without touching the store", async () => {
    await expect(renderPage("bad token!")).rejects.toThrow(NOT_FOUND);
    await expect(renderPage("%E0%A4%A")).rejects.toThrow(NOT_FOUND);
    expect(mockFind).not.toHaveBeenCalled();
  });

  test("renders a completed map with the signed-out CTA; the owner gets the email form", async () => {
    mockFind.mockResolvedValue(record());
    mockCookieMap.current = { mast_cm: TOKEN };
    const html = await renderPage(TOKEN);
    expect(html).toContain("Marketing Manager");
    expect(html).toContain("Send my Career Map");
    // The owner's sign-up link returns through the claim route with a signed claim for this map.
    const claimHref = /href="(\/sign-up\?redirect_url=%2Fapi%2Fcareer-map%2Fclaim%3Fclaim%3D[^"]+)"/.exec(html);
    expect(claimHref, "owner sign-up link carries a claim").not.toBeNull();
    expect(claimHref![1]).toContain("&amp;from=map");
    // The claim names the map id, never the share token that opens the map.
    expect(claimHref![1]).not.toContain(TOKEN);
    const redirect = new URL(`http://x${claimHref![1]!.replace(/&amp;/g, "&")}`).searchParams.get("redirect_url")!;
    const claim = new URL(`http://x${redirect}`).searchParams.get("claim");
    const { verifyCareerMapClaim } = await import("../../apps/web/lib/career-map/claim-token");
    expect(verifyCareerMapClaim(claim)).toBe("map-1");
    expect(html).not.toContain(EXAMPLE_CAREER_MAP_INPUT.split("\n")[2]); // never leaks raw input beyond quotes
  });

  test("no claim for a visitor, a signed-in owner or an already linked map", async () => {
    mockFind.mockResolvedValue(record());
    mockCookieMap.current = {};
    const visitorHtml = await renderPage(TOKEN);
    expect(visitorHtml).not.toContain("career-map%2Fclaim");
    expect(visitorHtml).toContain("/sign-up?redirect_url=%2Fdashboard%2Fproof&amp;from=map");

    mockCookieMap.current = { mast_cm: TOKEN };
    mockFind.mockResolvedValue(record({ learnerProfileId: "profile-9" }));
    expect(await renderPage(TOKEN)).not.toContain("career-map%2Fclaim");

    mockFind.mockResolvedValue(record());
    mockGetAuthSeed.mockResolvedValue({ userId: "user_1", name: "Signed In" });
    const signedInHtml = await renderPage(TOKEN);
    expect(signedInHtml).not.toContain("career-map%2Fclaim");
    expect(signedInHtml).not.toContain("/sign-up?");
  });

  test("an owner cookie holding several keys still proves ownership", async () => {
    const { addCareerMapOwnerKey, generateCareerMapOwnerKey, hashCareerMapOwnerKey } = await import("../../apps/web/lib/career-map/store");
    const olderKey = generateCareerMapOwnerKey();
    const cookieValue = addCareerMapOwnerKey(addCareerMapOwnerKey(null, olderKey), generateCareerMapOwnerKey());
    mockFind.mockResolvedValue(record({ ownerKeyHash: hashCareerMapOwnerKey(olderKey) }));
    mockCookieMap.current = { mast_cm_owner: cookieValue };
    expect(await renderPage(TOKEN)).toContain("Send my Career Map");
  });

  test("when ownerKeyHash is present, token-only cookie is treated as visitor and valid mast_cm_owner is owner", async () => {
    const { hashCareerMapOwnerKey } = await import("../../apps/web/lib/career-map/store");
    const hash = hashCareerMapOwnerKey("secret-owner-key");
    mockFind.mockResolvedValue(record({ ownerKeyHash: hash }));
    mockCookieMap.current = { mast_cm: TOKEN };
    const visitorHtml = await renderPage(TOKEN);
    expect(visitorHtml).not.toContain("Send my Career Map");
    expect(visitorHtml).not.toContain("Delete my map and résumé");

    mockCookieMap.current = { mast_cm: TOKEN, mast_cm_owner: "wrong-owner-key" };
    const wrongKeyHtml = await renderPage(TOKEN);
    expect(wrongKeyHtml).not.toContain("Send my Career Map");

    mockCookieMap.current = { mast_cm: TOKEN, mast_cm_owner: "secret-owner-key" };
    const ownerHtml = await renderPage(TOKEN);
    expect(ownerHtml).toContain("Send my Career Map");
    expect(ownerHtml).toContain("Delete my map and résumé");
  });

  test("a visitor on a shared link does not see the previous title; the owner does", async () => {
    const map = { ...EXAMPLE_CAREER_MAP, person: { ...EXAMPLE_CAREER_MAP.person, previousTitle: PREVIOUS_TITLE } };
    mockFind.mockResolvedValue(record({ map }));
    mockCookieMap.current = {};
    const visitorHtml = await renderPage(TOKEN);
    expect(visitorHtml).toContain("Marketing Manager");
    expect(visitorHtml).not.toContain(PREVIOUS_TITLE);
    expect(visitorHtml).toContain("Earlier experience");

    mockCookieMap.current = { mast_cm: TOKEN };
    const ownerHtml = await renderPage(TOKEN);
    expect(ownerHtml).toContain(PREVIOUS_TITLE);
    expect(ownerHtml).not.toContain("Earlier experience");
  });

  test("a visitor on a shared link sees no translation rows and not the previous field; the owner sees both", async () => {
    // Distinctive strings that appear nowhere else in the fixture.
    const translations = [
      {
        before: "Grommelt crate ledger upkeep",
        evidence: "Balanced the Grommelt crate ledger every Friday",
        now: "Reconciling Pellucid stock counts",
        explanation: "Postings now call the Grommelt ledger work Pellucid stock reconciliation.",
        postedAs: "Pellucid cycle counting",
      },
    ];
    const map = {
      ...EXAMPLE_CAREER_MAP,
      person: { ...EXAMPLE_CAREER_MAP.person, previousTitle: PREVIOUS_TITLE, previousField: PREVIOUS_FIELD },
      translations,
    };
    mockFind.mockResolvedValue(record({ map }));
    mockCookieMap.current = {};
    const visitorHtml = await renderPage(TOKEN);
    expect(visitorHtml).toContain("Marketing Manager");
    for (const secret of [PREVIOUS_TITLE, PREVIOUS_FIELD, "Quillmoor", "Grommelt crate ledger upkeep", "Pellucid", "What you did, translated", "career-map-translations"]) {
      expect(visitorHtml).not.toContain(secret);
    }
    expect(visitorHtml).toContain("Route map. From Earlier experience, a green route crosses to Product Marketing Manager on the green ");

    mockCookieMap.current = { mast_cm: TOKEN };
    const ownerHtml = await renderPage(TOKEN);
    for (const shown of [PREVIOUS_TITLE, PREVIOUS_FIELD, "Reconciling Pellucid stock counts", "Pellucid cycle counting", "What you did, translated"]) {
      expect(ownerHtml).toContain(shown);
    }
  });

  test("a visitor on a shared link sees the general proof plan, not the person's; the owner sees their own", async () => {
    // Distinctive strings in every proofPlan field; none appears elsewhere in the fixture.
    const proofPlan = {
      site: { headline: "Vintrell claims desk lead for Ospary carriers", summary: "Your page will show the Vintrell desk and the Ospary carrier work." },
      model: { name: "vintrell-claims-voice", sampleType: "Hollicrest denial letters", summary: "Paste 10 or more Hollicrest denial letters from the Vintrell desk." },
      buildLog: { firstPostTitle: "I turned the Ospary appeal checklist into one Draybourne workflow", summary: "Your first post: the Draybourne flow and the Ospary gap it closes." },
    };
    const values = [
      proofPlan.site.headline,
      proofPlan.site.summary,
      proofPlan.model.name,
      proofPlan.model.sampleType,
      proofPlan.model.summary,
      proofPlan.buildLog.firstPostTitle,
      proofPlan.buildLog.summary,
    ];
    mockFind.mockResolvedValue(record({ map: { ...EXAMPLE_CAREER_MAP, proofPlan } }));

    for (const modelLabIntent of [false, true]) {
      mockCookieMap.current = modelLabIntent ? { [MODEL_LAB_INTENT_COOKIE]: MODEL_LAB_INTENT_VALUE } : {};
      const visitorHtml = await renderPage(TOKEN);
      for (const secret of [...values, "Vintrell", "Ospary", "Hollicrest", "Draybourne"]) expect(visitorHtml).not.toContain(secret);
      expect(visitorHtml).toContain('id="career-map-proof"');
      expect(visitorHtml).toContain(CAREER_MAP_VISITOR_PROOF_HEADING);
      expect(visitorHtml).not.toContain("Your live proof &amp; badge plan");
      for (const card of ["1. Public portfolio site", "2. Custom AI writing", "3. Build log"]) expect(visitorHtml).toContain(card);
      expect(visitorHtml).toContain(CAREER_MAP_VISITOR_PROOF_PLAN.site.headline);
      expect(visitorHtml).toContain(CAREER_MAP_VISITOR_PROOF_PLAN.model.summary);
      expect(visitorHtml).toContain(CAREER_MAP_VISITOR_PROOF_PLAN.buildLog.firstPostTitle);
    }

    mockCookieMap.current = { mast_cm: TOKEN };
    const ownerHtml = await renderPage(TOKEN);
    for (const shown of values) expect(ownerHtml).toContain(shown);
    expect(ownerHtml).toContain("Your live proof &amp; badge plan");
    expect(ownerHtml).not.toContain(CAREER_MAP_VISITOR_PROOF_HEADING);
  });

  test("a visitor on a shared link sees the map but cannot save it by email", async () => {
    mockFind.mockResolvedValue(record());
    mockCookieMap.current = {};
    const html = await renderPage(TOKEN);
    expect(html).toContain("Marketing Manager");
    expect(html).not.toContain("Send my Career Map");
  });

  test("signed-in viewer gets the dashboard CTA and no email form", async () => {
    mockFind.mockResolvedValue(record());
    mockGetAuthSeed.mockResolvedValue({ userId: "user_1" });
    const html = await renderPage(TOKEN);
    expect(html).not.toContain("Send my Career Map");
    expect(html).toContain('href="/dashboard/proof"');
  });

  test("hides the email form when the map already has an email", async () => {
    mockFind.mockResolvedValue(record({ email: "person@example.com" }));
    const html = await renderPage(TOKEN);
    expect(html).not.toContain("Send my Career Map");
    expect(html).not.toContain("person@example.com");
  });

  test("generating and failed records render their own states", async () => {
    mockFind.mockResolvedValue(record({ status: "generating", map: null }));
    expect(await renderPage(TOKEN)).toContain('data-testid="career-map-generating"');

    mockFind.mockResolvedValue(record({ status: "failed", map: null, failureReason: "CAREER_MAP_INVALID_OUTPUT:UNGROUNDED" }));
    const failed = await renderPage(TOKEN);
    expect(failed).toContain('data-testid="career-map-failed"');
    expect(failed).toContain('href="/map"');
    expect(failed).not.toContain("UNGROUNDED");
  });

  test("metadata: one title form naming the posted title, noindex, OG image route", async () => {
    mockFind.mockResolvedValue(record());
    const { generateMetadata } = await import("../../apps/web/app/map/[token]/page");
    const metadata = await generateMetadata({ params: Promise.resolve({ token: TOKEN }) });
    expect(metadata.title).toBe("Product Marketing Manager: career map | My AI Skill Tutor");
    expect(metadata.robots).toEqual({ index: false, follow: false });
    const images = metadata.openGraph?.images as Array<{ url: string; width: number; height: number; alt: string }>;
    expect(images[0].url).toMatch(new RegExp(`/api/og/map/${TOKEN}$`));
    expect(images[0]).toMatchObject({ width: 1200, height: 630, alt: "Career map for Product Marketing Manager" });
    expect((metadata.twitter as { card?: string }).card).toBe("summary_large_image");
  });

  test("metadata for a completed map never names the previous title or field", async () => {
    const map = { ...EXAMPLE_CAREER_MAP, primary: { ...EXAMPLE_CAREER_MAP.primary, moveType: "adjacent" as const }, person: { ...EXAMPLE_CAREER_MAP.person, previousTitle: PREVIOUS_TITLE, previousField: PREVIOUS_FIELD } };
    mockFind.mockResolvedValue(record({ map }));
    const { generateMetadata } = await import("../../apps/web/app/map/[token]/page");
    const metadata = await generateMetadata({ params: Promise.resolve({ token: TOKEN }) });
    expect(metadata.title).toBe("Product Marketing Manager: career map | My AI Skill Tutor");
    const serialized = JSON.stringify(metadata);
    expect(serialized).not.toContain(PREVIOUS_TITLE);
    expect(serialized).not.toContain("Zephyrine");
    expect(serialized).not.toContain(PREVIOUS_FIELD);
    expect(serialized).not.toContain("→");
    expect(serialized).not.toContain("Career route from");
  });

  test("metadata for missing and unfinished maps stays noindex", async () => {
    const { generateMetadata } = await import("../../apps/web/app/map/[token]/page");
    mockFind.mockResolvedValue(null);
    expect((await generateMetadata({ params: Promise.resolve({ token: TOKEN }) })).robots).toEqual({ index: false, follow: false });
    mockFind.mockResolvedValue(record({ status: "generating", map: null }));
    const pending = await generateMetadata({ params: Promise.resolve({ token: TOKEN }) });
    expect(pending.robots).toEqual({ index: false, follow: false });
    expect(pending.openGraph).toBeUndefined();
  });
});

describe("GET /api/og/map/[token]", () => {
  test("returns a JSON 404 for an unknown token", async () => {
    mockFind.mockResolvedValue(null);
    const { GET } = await import("../../apps/web/app/api/og/map/[token]/route");
    const res = await GET(new Request("http://localhost/api/og/map/x"), { params: Promise.resolve({ token: TOKEN }) });
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ ok: false, error: { code: "CAREER_MAP_NOT_FOUND" } });
  });
});

describe("og image element", () => {
  test("shows only the destination: the posted title, its line, the brand and the address", async () => {
    const { careerMapOgElement, genericCareerMapOgElement } = await import("../../apps/web/components/career-map/og-image");
    const element = careerMapOgElement(EXAMPLE_CAREER_MAP);
    expect(element).not.toBeNull();
    const html = renderToStaticMarkup(element!);
    expect(html).toContain("Marketing Manager");
    expect(html).toContain("Top match");
    expect(html).toContain("Growth line");
    expect(html).toContain("My AI Skill Tutor");
    expect(html).toContain("myaiskilltutor.com/map");
    expect(html).not.toContain("Senior Marketing Manager");
    expect(html).not.toContain("Game Studio");
    expect(html).not.toContain("Same title, updated work");
    expect(html).not.toContain("Your route");
    expect(careerMapOgElement({ ...EXAMPLE_CAREER_MAP, primary: { ...EXAMPLE_CAREER_MAP.primary, titleId: "nope" } })).toBeNull();
    expect(renderToStaticMarkup(genericCareerMapOgElement())).toContain("Find your new job title");
  });

  test("the element tree never carries the previous title or field", async () => {
    const { careerMapOgElement } = await import("../../apps/web/components/career-map/og-image");
    for (const moveType of ["same-title", "adjacent", "new-title"] as const) {
      const map = { ...EXAMPLE_CAREER_MAP, primary: { ...EXAMPLE_CAREER_MAP.primary, moveType }, person: { ...EXAMPLE_CAREER_MAP.person, previousTitle: PREVIOUS_TITLE, previousField: PREVIOUS_FIELD } };
      const element = careerMapOgElement(map)!;
      const html = renderToStaticMarkup(element);
      expect(html).toContain("Marketing Manager");
      for (const secret of [PREVIOUS_TITLE, "Zephyrine", PREVIOUS_FIELD]) {
        expect(html).not.toContain(secret);
        expect(JSON.stringify(element.props)).not.toContain(secret);
      }
    }
  });

  test("the title still steps down by length", async () => {
    const { careerMapOgTitleSize, estimateCareerMapOgTitleRight, CAREER_MAP_OG_SIZE, CAREER_MAP_OG_TITLE_RIGHT_MARGIN } = await import("../../apps/web/components/career-map/og-image");
    expect(careerMapOgTitleSize("Marketing Manager")).toBe(88);
    expect(careerMapOgTitleSize("Legal AI Operations Specialist")).toBe(60);
    expect(estimateCareerMapOgTitleRight("Legal AI Operations Specialist")).toBeLessThanOrEqual(CAREER_MAP_OG_SIZE.width - CAREER_MAP_OG_TITLE_RIGHT_MARGIN);
  });
});
