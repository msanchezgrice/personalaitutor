import { afterEach, describe, expect, test, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { CAREER_ROLE_FAMILIES, applyTitleCountOverlay, clearTitleCountOverlay, findFamilyByTitle, HEADLINE_MIN_POSTINGS } from "@aitutor/shared";

/**
 * 2026-12b ad images (brief section A): drawn from code at 1080x1350 and
 * 1080x1920, counts and dates read from the snapshot at render time, no
 * forbidden count wording, voice model and Model Lab kept apart.
 */

vi.stubGlobal("React", React);
// No network in unit tests: render with next/og's bundled font.
vi.mock("@/components/career-map/og-image", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/career-map/og-image")>()),
  loadCareerMapOgFonts: async () => [],
}));

import { AD_2026_12B_IDS, ad2026_12bElement } from "@/lib/ad-creatives-2026-12b";
import { GET as adImage } from "@/app/api/og/ad/[id]/route";

function text(id: string, format: "feed" | "story" = "feed") {
  const element = ad2026_12bElement(id, format);
  expect(element, `${id} ${format}`).toBeTruthy();
  return renderToStaticMarkup(element!).replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
}

function pngSize(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

afterEach(() => clearTitleCountOverlay());

describe("2026-12b creatives", () => {
  test("nine ads", () => {
    expect(AD_2026_12B_IDS).toEqual([
      "map-route-store-ops",
      "map-route-csr-csm",
      "count-ops-manager",
      "privacy-title-stays-yours",
      "offer-career-switch-99",
      "voice-model-try-my-model",
      "model-lab-side-by-side",
      "teacher-careers-after",
      "ask-your-ai-connector",
    ]);
  });

  test.each(AD_2026_12B_IDS)("%s: no forbidden wording, no old price", (id) => {
    for (const format of ["feed", "story"] as const) {
      const html = text(id, format);
      expect(html).not.toMatch(/open jobs|demand|hiring now|\$299|free trial/i);
      expect(html).toContain("My AI Skill Tutor");
    }
  });

  test.each(AD_2026_12B_IDS)("%s carries the same portrait, wordmark and type as its destination", (id) => {
    for (const format of ["feed", "story"] as const) {
      const html = text(id, format);
      expect(html.includes("data:image/jpeg;base64,")).toBe(true);
      expect(html.includes('fill="#FFBA12"')).toBe(true);
      expect(html.includes("Bricolage Grotesque")).toBe(true);
    }
  });

  test("route ids only accept registered campaign creatives", () => {
    expect(ad2026_12bElement("toString", "feed")).toBeNull();
    expect(ad2026_12bElement("__proto__", "story")).toBeNull();
  });

  test("count ads read the snapshot and print its date", () => {
    expect(text("map-route-store-ops")).toContain("About 8,290 US postings had this title in the last 30 days");
    expect(text("map-route-store-ops")).toContain("Checked Dec 10, 2026.");
    expect(text("count-ops-manager")).toContain("8,290");
    expect(text("count-ops-manager")).toContain("(checked Dec 10, 2026)");
    const teacher = text("teacher-careers-after");
    for (const line of ["About 238 US postings", "About 821 US postings", "About 1,356 US postings"]) expect(teacher).toContain(line);
    expect(text("ask-your-ai-connector")).toContain("About 766 US postings, last 30 days (Dec 10, 2026)");
  });

  test("a newer count re-renders the image without a code change", () => {
    applyTitleCountOverlay([{ title: "Operations Manager", count: 9001, checkedAt: "2026-12-17" }]);
    const html = text("count-ops-manager");
    expect(html).toContain("9,001");
    expect(html).toContain("Dec 17, 2026");
  });

  test("a headline title under 25 makes the ad unrenderable", () => {
    applyTitleCountOverlay([{ title: "Operations Manager", count: HEADLINE_MIN_POSTINGS - 1, checkedAt: "2026-12-17" }]);
    expect(ad2026_12bElement("count-ops-manager", "feed")).toBeNull();
  });

  test("voice model ad never says fine-tuned or trained; Model Lab ad never says visitors can try it", () => {
    const voice = text("voice-model-try-my-model");
    expect(voice).toContain("not fine-tuned");
    expect(voice.replace("not fine-tuned", "")).not.toMatch(/fine-tun|trained/i);
    const lab = text("model-lab-side-by-side");
    expect(lab).not.toMatch(/visitors|try it/i);
    expect(lab).toContain("$99 once for 90 days");
  });

  test("catalog claims hold: teacher rows list Teacher as a background; Operations Manager lists Store Manager", () => {
    const lists = (title: string, background: string) => {
      const family = findFamilyByTitle(title)?.family ?? CAREER_ROLE_FAMILIES.find((f) => f.title === title);
      expect(family, title).toBeTruthy();
      return family!.sourceBackgrounds.some((b) => b.toLowerCase().includes(background.toLowerCase()));
    };
    for (const title of ["Instructional Designer", "Customer Success Manager", "AI Trainer"]) expect(lists(title, "teacher"), title).toBe(true);
    expect(lists("Operations Manager", "store manager")).toBe(true);
  });

  test("no ad implies measured career moves: catalog backgrounds are editorial, not counted moves", () => {
    for (const id of AD_2026_12B_IDS) expect(text(id), id).not.toMatch(/often move|move into|common route|people move/i);
    expect(text("teacher-careers-after").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")).toContain("Jobs that list teacher as a background.");
    expect(text("map-route-csr-csm")).toContain("Customer Success Manager lists Customer Service Representative as a background in our job-title catalog.");
  });

  test("examples are labelled", () => {
    expect(text("privacy-title-stays-yours")).toContain("Maya is fictional");
    expect(text("map-route-csr-csm")).toContain("Example route");
    expect(text("ask-your-ai-connector")).toContain("Example answer");
  });
});

describe("/api/og/ad/[id]", () => {
  test.each([
    ["feed", { width: 1080, height: 1350 }],
    ["story", { width: 1080, height: 1920 }],
  ] as const)("renders a %s PNG at its size", async (format, size) => {
    const res = await adImage(new Request(`http://localhost/api/og/ad/count-ops-manager?format=${format}`), {
      params: Promise.resolve({ id: "count-ops-manager" }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(pngSize(new Uint8Array(await res.arrayBuffer()))).toEqual(size);
  }, 30_000);

  test("404s for an unknown id and for a count under its floor", async () => {
    const unknown = await adImage(new Request("http://localhost/api/og/ad/nope"), { params: Promise.resolve({ id: "nope" }) });
    expect(unknown.status).toBe(404);
    applyTitleCountOverlay([{ title: "Operations Manager", count: 3, checkedAt: "2026-12-17" }]);
    const low = await adImage(new Request("http://localhost/api/og/ad/count-ops-manager"), { params: Promise.resolve({ id: "count-ops-manager" }) });
    expect(low.status).toBe(404);
  });

  test("the Model Lab ads keep rendering by id", async () => {
    const res = await adImage(new Request("http://localhost/api/og/ad/base_vs_yours"), { params: Promise.resolve({ id: "base_vs_yours" }) });
    expect(res.status).toBe(200);
  }, 30_000);
});
