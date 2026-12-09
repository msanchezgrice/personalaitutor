import { describe, expect, test, vi, beforeEach, afterEach } from "vitest";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { NextRequest } from "../../apps/web/node_modules/next/server.js";
import {
  EXAMPLE_CAREER_MAP_INPUT,
  isShortOneLineCareerMapInput,
  type CareerMap,
} from "@aitutor/shared";
import { HONEST_EXAMPLE_MAP } from "./career-map-fixtures";

(globalThis as { React?: typeof React }).React = React;

const mockGetAuthSeed = vi.fn();

vi.mock("@/lib/auth", () => ({
  getAuthSeed: () => mockGetAuthSeed(),
}));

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

import { buildCareerMapPrompt, evaluateCareerMapOutput } from "@/lib/career-map/generate";
import { resetCareerMapStateForTests } from "@/lib/career-map/store";
import { POST as createMapPost } from "../../apps/web/app/api/career-map/route";
import { DELETE as deleteMapRoute, GET as getMapRoute } from "../../apps/web/app/api/career-map/[token]/route";
import { getStripeServerClient, sendTrialEndingReminderEmail } from "@/lib/stripe-server";
import { CareerMapResult } from "../../apps/web/components/career-map/career-map-result";

describe("lean truthful career map upgrades", () => {
  test("short 1-line inputs like Detection & Investigative Analyst Sr., currently Security Professional succeed with grounded quotes", () => {
    const shortInput = "Detection & Investigative Analyst Sr., currently Security Professional";
    expect(isShortOneLineCareerMapInput(shortInput)).toBe(true);
    expect(isShortOneLineCareerMapInput(EXAMPLE_CAREER_MAP_INPUT)).toBe(false);

    const prompt = buildCareerMapPrompt({ inputText: shortInput });
    expect(prompt).toContain("THREE AI-era job titles");
    expect(prompt).toContain("give 1 to 3 translations");

    const oneLineAnswer = {
      inputKind: "work",
      person: {
        displayName: null,
        previousTitle: "Detection & Investigative Analyst Sr.",
        previousField: "Investigations",
        yearsExperience: null,
      },
      primary: {
        titleId: "ai-policy-analyst",
        fit: "good",
        summary: "Your investigative analyst and security experience is strong groundwork for policy and risk escalation review.",
        whatCounted: ["Detection & Investigative Analyst Sr.", "made up hallucinated quote"],
      },
      alternates: [
        {
          titleId: "ai-quality-lead",
          fit: "good",
          reason: "Fits if you want to run review queues and quality gates, leaning on your analyst background.",
          whatCounted: ["Detection & Investigative Analyst Sr"],
        },
        {
          titleId: "ai-operations-lead",
          fit: "stretch",
          reason: "Fits if you lean toward physical and operational security workflows.",
          whatCounted: ["Security Professional"],
        },
      ],
      translations: [
        {
          before: "Worked as a Detection & Investigative Analyst Sr.",
          evidence: "Detection & Investigative Analyst Sr.",
          now: "Evaluating risk and safety rules",
          explanation: "Investigative review work is direct groundwork for auditing flagged outputs.",
        },
        {
          before: "Currently working as a Security Professional",
          evidence: "currently Security Professional",
          now: "Monitoring operational escalation queues",
          explanation: "Frontline security work carries over to incident triage and escalation rules.",
        },
      ],
      gaps: [
        { gap: "No day-to-day task examples beyond your job titles yet", closeWith: "Add 2 to 3 specific workflows you handled to sharpen this map." },
        { gap: "No public write-up showing your review rubric", closeWith: "Write one short case review check in Proof Studio." },
      ],
      proofPlan: {
        site: { headline: "Risk and quality reviewer for operational AI", summary: "A page that shows your investigative background and review work." },
        model: { name: "analyst-voice", sampleType: "incident summaries", summary: "Paste 10 or more short incident summaries or handoff notes you wrote." },
        buildLog: { firstPostTitle: "How I audit flagged cases with a repeatable checklist", summary: "Your first post: the checklist and what human review catches." },
      },
    };

    const evaluation = evaluateCareerMapOutput(JSON.stringify(oneLineAnswer), shortInput);
    expect(evaluation.ok).toBe(true);
    if (!evaluation.ok) return;

    expect(evaluation.map.alternates).toHaveLength(2);
    expect(evaluation.map.translations).toHaveLength(2);
    // Ungrounded quote inside primary.whatCounted was dropped cleanly while the grounded quote stayed.
    expect(evaluation.map.primary.whatCounted).toEqual(["Detection & Investigative Analyst Sr"]);
    expect(evaluation.map.alternates[0].whatCounted).toEqual(["Detection & Investigative Analyst Sr"]);
    expect(evaluation.map.alternates[1].whatCounted).toEqual(["Security Professional"]);

    // Renders all 3 matched roles + "What counted" quotes + non-blocking 1-line hint cleanly.
    const html = renderToStaticMarkup(
      createElement(CareerMapResult, {
        mapId: "map-short",
        token: "tok_shortinput123456",
        map: evaluation.map as CareerMap,
        source: "describe",
        hasEmail: false,
        signedIn: false,
        viewer: "owner",
        isShortInput: true,
        shareUrl: "https://www.myaiskilltutor.com/map/tok_shortinput123456",
      }),
    );
    expect(html).toContain("Your 3 matched AI-era roles");
    expect(html).toContain("What counted from what you wrote");
    expect(html).toContain("Security Professional");
    expect(html).toContain("Send my Career Map");
    expect(html).toContain("add 2–3 specific tasks to sharpen your matches");
    expect(html).not.toContain("made up hallucinated quote");
  });

  test("caps alternates at 2 (3 roles total) even if model outputs 3 alternates", () => {
    const fourRoleRaw = {
      ...structuredClone(HONEST_EXAMPLE_MAP),
      inputKind: "work",
      primary: {
        ...HONEST_EXAMPLE_MAP.primary,
        whatCounted: ["Planned 4 global game launches", "Wrote player emails to 12M players"],
      },
      alternates: [
        { ...HONEST_EXAMPLE_MAP.alternates[0], whatCounted: ["Wrote player emails to 12M players"] },
        { ...HONEST_EXAMPLE_MAP.alternates[1], whatCounted: ["Grew a 90k-member Discord community"] },
        { titleId: "ai-engineer", reason: "Extra fourth role that should be trimmed." },
      ],
    };

    const evaluation = evaluateCareerMapOutput(JSON.stringify(fourRoleRaw), EXAMPLE_CAREER_MAP_INPUT);
    expect(evaluation.ok).toBe(true);
    if (!evaluation.ok) return;
    expect(evaluation.map.alternates).toHaveLength(2);
    expect(evaluation.map.primary.whatCounted).toEqual(["Planned 4 global game launches", "Wrote player emails to 12M players"]);
  });
});

describe("DELETE /api/career-map/[token] and trial_will_end reminder", () => {
  beforeEach(() => {
    resetCareerMapStateForTests();
    vi.unstubAllEnvs();
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    mockGetAuthSeed.mockReset();
    mockGetAuthSeed.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test("owner cookie can permanently delete a map while non-owners receive 403", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ output_text: JSON.stringify(HONEST_EXAMPLE_MAP) }), { status: 200 })),
    );

    const createReq = new NextRequest("http://localhost:3000/api/career-map", {
      method: "POST",
      headers: { "content-type": "application/json", host: "localhost:3000" },
      body: JSON.stringify({ text: EXAMPLE_CAREER_MAP_INPUT, source: "paste" }),
    });
    const createdRes = await createMapPost(createReq);
    expect(createdRes.status).toBe(200);
    const createdJson = (await createdRes.json()) as { token: string };
    const token = createdJson.token;

    // Unauthorized caller cannot delete
    const deniedRes = await deleteMapRoute(
      new Request(`http://localhost:3000/api/career-map/${token}`, { method: "DELETE" }),
      { params: Promise.resolve({ token }) },
    );
    expect(deniedRes.status).toBe(403);

    // Owner cookie deletes cleanly and removes the map
    const okRes = await deleteMapRoute(
      new Request(`http://localhost:3000/api/career-map/${token}`, {
        method: "DELETE",
        headers: { cookie: `mast_cm=${encodeURIComponent(token)}` },
      }),
      { params: Promise.resolve({ token }) },
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ ok: true, deleted: true });

    const afterGet = await getMapRoute(new Request(`http://localhost:3000/api/career-map/${token}`), {
      params: Promise.resolve({ token }),
    });
    expect(afterGet.status).toBe(404);
  });

  test("sendTrialEndingReminderEmail dispatches Resend reminder using Stripe customer email", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_dummy");
    const sentEmails: Array<{ to: string[]; subject: string; text: string }> = [];

    const stripe = getStripeServerClient();
    vi.spyOn(stripe.customers, "retrieve").mockResolvedValue({
      id: "cus_test",
      email: "user@example.com",
      deleted: false,
    } as never);

    vi.stubGlobal("fetch", async (url: RequestInfo | URL, init?: RequestInit) => {
      const target = String(url);
      if (target.includes("api.resend.com/emails")) {
        const body = JSON.parse(String(init?.body ?? "{}"));
        sentEmails.push(body);
        return new Response(JSON.stringify({ id: "email_1" }), { status: 200 });
      }
      throw new Error(`Unexpected fetch: ${target}`);
    });

    const ok = await sendTrialEndingReminderEmail({
      userId: "user_trial_1",
      subscription: {
        id: "sub_1",
        customer: "cus_test",
        trial_end: Math.floor(Date.now() / 1000) + 172800,
        items: {
          data: [{ price: { unit_amount: 4999, recurring: { interval: "month" } } }],
        },
      } as never,
    });

    expect(ok).toBe(true);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toEqual(["user@example.com"]);
    expect(sentEmails[0].text).toContain("$49.99/month");
    expect(sentEmails[0].text).toContain("Cancel before");
  });
});
