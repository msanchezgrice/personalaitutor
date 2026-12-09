import { describe, expect, test, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "../../apps/web/node_modules/next/server.js";
import {
  CAREER_MAP_TITLES,
  compareCareerMaps,
  computeResumeOverlap,
  EXAMPLE_CAREER_MAP_INPUT,
  formatBlsBenchmark,
} from "@aitutor/shared";
import { HONEST_EXAMPLE_MAP } from "./career-map-fixtures";

const mockGetAuthSeed = vi.fn();

vi.mock("@/lib/auth", () => ({
  getAuthSeed: () => mockGetAuthSeed(),
}));

import { evaluateCareerMapOutput } from "@/lib/career-map/generate";
import { resetCareerMapStateForTests } from "@/lib/career-map/store";
import { POST as createMapPost } from "../../apps/web/app/api/career-map/route";
import { DELETE as deleteMapRoute, GET as getMapRoute } from "../../apps/web/app/api/career-map/[token]/route";
import { getStripeServerClient, sendTrialEndingReminderEmail } from "@/lib/stripe-server";

describe("career map v2 upgrades", () => {
  test("every catalog title maps to a verified May 2025 BLS OEWS benchmark", () => {
    for (const entry of CAREER_MAP_TITLES) {
      const bench = formatBlsBenchmark(entry.id);
      expect(bench, entry.id).not.toBeNull();
      expect(bench!.citationText).toContain("BLS OEWS");
      expect(bench!.citationText).toContain("May 2025");
      expect(bench!.rangeText).toMatch(/^\$[\d,]+–\$[\d,]+$/);
    }
  });

  test("evaluateCareerMapOutput validates deep fields, grounds quotes with spans, and blocks invented bullet metrics", () => {
    const richAnswer = {
      ...structuredClone(HONEST_EXAMPLE_MAP),
      inputKind: "work",
      evidenceLedger: [
        {
          id: "f1",
          type: "quantified_result",
          quote: "Planned 4 global game launches",
          signals: ["campaign orchestration", "cross-functional delivery"],
        },
        {
          id: "f2",
          type: "responsibility",
          quote: "Wrote player emails to 12M players",
          signals: ["editorial review", "stakeholder alignment"],
        },
      ],
      primary: {
        ...HONEST_EXAMPLE_MAP.primary,
        whatCounted: ["Planned 4 global game launches", "Ran paid campaigns on 6 ad networks"],
        titleVariants: ["Go-to-Market Automation Lead", "Growth Systems Manager"],
        searchStrings: ['"GTM engineer" OR "growth automation"', '"marketing operations" AI workflows'],
        bulletRewrites: [
          {
            before: "Planned 4 global game launches and coordinated asset handoffs.",
            after: "Structured 4 multi-team launch checklists and approval flows to support automated GTM workflows [add time saved].",
            evidence: "Planned 4 global game launches",
          },
          {
            before: "Invented fake metric bullet.",
            after: "Cut launch prep time by 94% across 18 departments.",
            evidence: "Planned 4 global game launches",
          },
        ],
        polishChecklist: [
          { skill: "Map one launch brief into an n8n workflow", durationLabel: "About 30 min", stepHint: "Draft steps only" },
          { skill: "Write 10 test prompts for brand tone QA", durationLabel: "About 30 min" },
        ],
        liveProofProject: {
          title: "Launch Readiness Checklist & QA Router",
          artifactType: "Interactive workflow audit",
          whatItDoes: "Checks campaign launch briefs against studio tone rules before approvals.",
          whatItProves: "Shows structured launch rigor translated into repeatable quality checks.",
          buildSteps: [
            "List the 4 global game launches approval gates",
            "Write pass/fail rubric checks for player messaging",
          ],
          interviewTalkTrack: "Running 4 launches is groundwork for designing repeatable automated review gates.",
        },
        honestNote: "Fewer roles use the exact title Go-to-Market Engineer outside software teams, so filter by Growth Systems as well.",
      },
      alternates: [
        HONEST_EXAMPLE_MAP.alternates[0],
        HONEST_EXAMPLE_MAP.alternates[1],
        {
          titleId: "creative-ops-engineer",
          fit: "good",
          reason: "Fits if you lean toward ad-network testing and creative production workflows.",
          whatCounted: ["Ran paid campaigns on 6 ad networks"],
        },
      ],
    };

    const evaluation = evaluateCareerMapOutput(JSON.stringify(richAnswer), EXAMPLE_CAREER_MAP_INPUT);
    expect(evaluation.ok).toBe(true);
    if (!evaluation.ok) return;

    expect(evaluation.map.alternates).toHaveLength(3);
    expect(evaluation.map.evidenceLedger?.[0].span).toBeTruthy();
    // Bullet #1 keeps [add time saved] without invented numbers; bullet #2 with 94% & 18 was stripped.
    expect(evaluation.map.primary.bulletRewrites).toHaveLength(1);
    expect(evaluation.map.primary.bulletRewrites?.[0].after).toContain("[add time saved]");
    expect(evaluation.map.primary.liveProofProject?.title).toBe("Launch Readiness Checklist & QA Router");
  });

  test("compareCareerMaps detects high overlap, flags numerical disagreements, and merges strongest lines", () => {
    const textA = [
      "Maintenance Engineer at regional power plant",
      "Led root-cause investigations across turbines and control loops.",
      "Authored compliance SOPs and operator checklists for 10 technicians.",
      "Coordinated vendor contractor repairs across 3 facilities.",
    ].join("\n");

    const textB = [
      "Operations & Reliability Lead — power generation",
      "Led root-cause investigations across turbines and control loops reducing downtime by 22%.",
      "Authored compliance SOPs and operator checklists for 14 technicians.",
      "Coordinated vendor contractor repairs across 3 facilities.",
    ].join("\n");

    const overlap = computeResumeOverlap(textA, textB);
    expect(overlap).toBeGreaterThanOrEqual(0.6);

    const mapA = structuredClone(HONEST_EXAMPLE_MAP);
    const mapB = structuredClone(HONEST_EXAMPLE_MAP);
    mapB.primary.titleId = "ai-operations-lead";

    const comparison = compareCareerMaps(
      { token: "map_a", inputText: textA, map: mapA },
      { token: "map_b", inputText: textB, map: mapB },
    );

    expect(comparison.overlapScore).toBeGreaterThanOrEqual(0.6);
    expect(comparison.disagreements.length).toBeGreaterThan(0);
    expect(comparison.bestOfMerge.some((row) => row.source === "B" && row.text.includes("22%"))).toBe(true);
    expect(comparison.scoreCaveat).toContain("not a prediction of callbacks");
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
