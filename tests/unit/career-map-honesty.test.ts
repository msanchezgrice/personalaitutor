import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  CAREER_MAP_TITLES,
  EXAMPLE_CAREER_MAP,
  EXAMPLE_CAREER_MAP_INPUT,
  careerMapSchema,
  isEvidenceGrounded,
  type CareerMap,
} from "@aitutor/shared";
import {
  CAREER_MAP_NOT_WORK_ERROR,
  buildCareerMapPrompt,
  evaluateCareerMapOutput,
  findCurrentAiClaim,
  generateCareerMap,
  groundYearsExperience,
  impliesCurrentAiWork,
  inventedYears,
} from "../../apps/web/lib/career-map/generate";
import {
  CAREER_MAP_ERROR_CODES,
  careerMapSourceWords,
  describeCareerMapError,
  describeStoredFailure,
} from "../../apps/web/components/career-map/input-helpers";
import {
  CAREER_MAP_OG_SIZE,
  CAREER_MAP_OG_TITLE_RIGHT_MARGIN,
  careerMapOgTitleSize,
  estimateCareerMapOgTitleRight,
} from "../../apps/web/components/career-map/og-image";
import { HONEST_EXAMPLE_MAP } from "./career-map-fixtures";

/*
 * Honesty fixes from the synthetic QA run of 2026-11-26
 * (thoughts/shared/qa/2026-11-26-synthetic). The model is mocked; the inputs
 * are the QA fixtures.
 */

const root = path.resolve(__dirname, "../..");
const fixture = (name: string) => readFileSync(path.join(root, "thoughts/shared/qa/2026-11-26-synthetic/fixtures", name), "utf8");

const RECIPE = fixture("m-recipe.txt");
const PARALEGAL = fixture("d-paralegal-source.txt");
const SUPPORT = fixture("d-support-lead.txt");
const QA_TESTER = fixture("m-qa-tester.txt");
const SPANISH = fixture("m-marketing-es.txt");

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function mockOpenAi(...answers: Array<string | object>) {
  const calls: Array<{ input: string }> = [];
  const queue = answers.map((answer) => (typeof answer === "string" ? answer : JSON.stringify(answer)));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      calls.push(JSON.parse(String(init.body)));
      const next = queue.shift();
      if (next === undefined) throw new Error("UNEXPECTED_FETCH");
      return { ok: true, status: 200, json: async () => ({ output_text: next }), text: async () => "" };
    }),
  );
  return calls;
}

/** An honest answer for the paralegal résumé (no AI in the input). */
function paralegalAnswer(): CareerMap & { inputKind: string } {
  return {
    inputKind: "work",
    person: { displayName: "Delphine Okafor-Reyes", previousTitle: "Senior Paralegal", previousField: "Law Firm", yearsExperience: null },
    primary: {
      // The person is still a Paralegal: that live family is the primary (same-title rule).
      titleId: "paralegal",
      fit: "good",
      summary: "Your document review and discovery drafting are the groundwork for running AI-assisted review a lawyer can sign off on.",
      whatCounted: ["Manage document review and production for commercial litigation matters"],
    },
    alternates: [
      {
        titleId: "compliance-analyst",
        reason: "Fits if you would rather define guardrails and compliance checks. Leans on your privilege-log and custody work.",
        whatCounted: ["keep chain-of-custody documentation complete for every production set"],
      },
      {
        titleId: "ai-governance-manager",
        reason: "Fits if you want to keep the documents an assistant answers from accurate. Leans on your chain-of-custody work.",
        whatCounted: ["Draft first-pass discovery requests, deposition summaries and privilege logs"],
      },
      {
        titleId: "ai-trainer",
        reason: "Fits if you want to grade AI legal drafts against litigation quality standards.",
        whatCounted: ["Maintain the litigation calendar and filing deadlines for a team of six attorneys"],
      },
    ],
    translations: [
      {
        before: "Managed document review and production",
        evidence: "Manage document review and production for commercial litigation matters",
        now: "Designing document review checks",
        explanation: "Knowing what a complete, defensible review looks like is the groundwork for checking what an AI review tool produces.",
      },
      {
        before: "Drafted discovery requests and privilege logs",
        evidence: "Draft first-pass discovery requests, deposition summaries and privilege logs",
        now: "Writing first-pass drafting templates",
        explanation: "First-pass drafts follow patterns. This carries over to writing the instructions and checks for AI drafts.",
      },
      {
        before: "Kept chain-of-custody records complete",
        evidence: "keep chain-of-custody documentation complete for every production set",
        now: "Keeping audit trails for reviews",
        explanation: "This carries over to keeping a record of what an AI tool did and who checked it.",
      },
      {
        before: "Kept the calendar and deadlines for six attorneys",
        evidence: "Maintain the litigation calendar and filing deadlines for a team of six attorneys",
        now: "Setting up deadline reminder workflows",
        explanation: "Tracking deadlines across a team is the groundwork for automating reminders and conflict checks.",
      },
    ],
    gaps: [
      { gap: "Nothing shows you checking the output of an AI review tool", closeWith: "Run one sample review set through a tool and write up what it missed." },
      { gap: "No public work a hiring lawyer can open", closeWith: "Publish your site and your first build log post." },
    ],
    proofPlan: {
      site: { headline: "Legal AI operations specialist for litigation teams", summary: "A page that shows your new title, the review work above and your first AI review check." },
      model: { name: "delphine-voice", sampleType: "deposition summaries", summary: "Paste 10 or more deposition summaries or discovery requests you wrote." },
      buildLog: { firstPostTitle: "I built a checklist for AI privilege-log drafts", summary: "Your first post: the checklist, a test on sample documents and what it missed." },
    },
    neighbors: [],
  };
}

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.stubEnv("OPENAI_API_KEY", "test-key");
  vi.stubEnv("OPENAI_MODEL", "test-model");
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("1. text that is not about work is refused", () => {
  test("the prompt defines inputKind tightly", () => {
    const prompt = buildCareerMapPrompt({ inputText: RECIPE });
    expect(prompt).toContain('"inputKind": "work" | "not_work"');
    expect(prompt).toContain(
      'inputKind is \\"not_work\\" only when the text does not describe a person\'s job, tasks or work history at all: a recipe, song lyrics, a story, code, a question or request to you, or random text.'.replace(/\\"/g, '"'),
    );
    expect(prompt).toContain('A short or casual description of a job is "work".');
    expect(prompt).toContain('Hobbies or volunteer work described as tasks are "work".');
  });

  test("the banana bread recipe: not_work fails with NOT_WORK after one call, no retry", async () => {
    const calls = mockOpenAi({ ...clone(paralegalAnswer()), inputKind: "not_work", translations: [] });
    await expect(generateCareerMap({ inputText: RECIPE })).rejects.toThrow(CAREER_MAP_NOT_WORK_ERROR);
    expect(calls).toHaveLength(1);
  });

  test("not_work wins even when the model also wrote translations", async () => {
    const answer = { ...clone(HONEST_EXAMPLE_MAP), inputKind: "not_work" };
    const calls = mockOpenAi(answer, HONEST_EXAMPLE_MAP);
    await expect(generateCareerMap({ inputText: EXAMPLE_CAREER_MAP_INPUT })).rejects.toThrow("CAREER_MAP_INVALID_OUTPUT:NOT_WORK");
    expect(calls).toHaveLength(1);
  });

  test("a missing translations field is NOT_WORK too", () => {
    const answer = clone(paralegalAnswer()) as Record<string, unknown>;
    delete answer.translations;
    expect(evaluateCareerMapOutput(JSON.stringify(answer), PARALEGAL)).toMatchObject({ ok: false, code: "NOT_WORK" });
  });

  test("a casual description marked work maps, and inputKind is not stored", async () => {
    const answer = {
      ...clone(HONEST_EXAMPLE_MAP),
      inputKind: "work",
      person: { displayName: null, previousTitle: "QA Tester", previousField: "Game Studio", yearsExperience: "about 3 years" },
      primary: {
        titleId: "qa-analyst",
        fit: "good",
        summary: "Your bug reports and build testing are the groundwork for writing the test cases that show where an AI system fails.",
        whatCounted: ["wrote bug reports with repro steps and screen recordings"],
      },
      alternates: [
        {
          titleId: "product-analyst",
          fit: "good",
          reason: "Fits if you want to own release gates and regression checks for an AI product.",
          whatCounted: ["checked that each store update didn't break the tutorial"],
        },
        {
          titleId: "business-analyst",
          fit: "stretch",
          reason: "Fits if you want to define acceptance criteria and launch readiness across teams.",
          whatCounted: ["played new builds for hours"],
        },
        {
          titleId: "ai-trainer",
          fit: "good",
          reason: "Fits if you prefer grading examples and logging failure patterns directly.",
          whatCounted: ["wrote bug reports with repro steps and screen recordings"],
        },
      ],
      translations: [
        { before: "Played new builds", evidence: "played new builds for hours", now: "Testing new releases by hand", explanation: "Hours of hands-on play is how you learn where a system breaks." },
        { before: "Wrote bug reports", evidence: "wrote bug reports with repro steps and screen recordings", now: "Writing clear failure reports", explanation: "Clear repro steps are what makes a model failure fixable." },
        { before: "Checked updates", evidence: "checked that each store update didn't break the tutorial", now: "Writing regression checks", explanation: "Checking that an update broke nothing carries over to model updates." },
      ],
    };
    mockOpenAi(answer);
    const { map } = await generateCareerMap({ inputText: QA_TESTER });
    expect(map).not.toHaveProperty("inputKind");
    expect(map.person.yearsExperience).toBe("about 3 years");
    expect(careerMapSchema.safeParse(map).success).toBe(true);
  });

  test("no inputKind at all is read as work (older answers keep working)", () => {
    expect(evaluateCareerMapOutput(JSON.stringify(HONEST_EXAMPLE_MAP), EXAMPLE_CAREER_MAP_INPUT).ok).toBe(true);
  });

  test("client copy: edit action, keeps the text, plain sentence", () => {
    expect(CAREER_MAP_ERROR_CODES).toContain("CAREER_MAP_NOT_WORK");
    const copy = describeCareerMapError({ code: "CAREER_MAP_NOT_WORK", status: 422 });
    expect(copy.action).toBe("edit");
    expect(copy.title).toBe("This doesn't read like a job yet");
    expect(copy.message).toContain("Tell us about a job: your title, what you did most weeks, and one thing you are proud of.");
    expect(copy.message).toContain("Your text is still in the box.");
    expect(copy.message).not.toMatch(/[A-Z]{3,}_[A-Z]/);
  });

  test("stored failures explain NOT_WORK without the raw code", () => {
    const sentence = describeStoredFailure(CAREER_MAP_NOT_WORK_ERROR);
    expect(sentence).toContain("didn't describe a job");
    expect(sentence).not.toMatch(/[A-Z]{3,}_[A-Z]/);
    expect(sentence).not.toBe(describeStoredFailure("CAREER_MAP_INVALID_OUTPUT:primary.titleId"));
  });
});

describe("2. a quote comes from a single line of the input", () => {
  // The QA recipe quote: four ingredient lines joined into one string.
  const joined = "3 ripe bananas, mashed 1/3 cup melted butter 3/4 cup sugar 1 egg, beaten";

  test("the joined quote only matches once whitespace is collapsed", () => {
    expect(isEvidenceGrounded(joined, RECIPE)).toBe(true); // why it passed in production
    expect(RECIPE.includes(joined)).toBe(false);
  });

  test("a translation quoting across lines is dropped", () => {
    const answer = {
      ...clone(paralegalAnswer()),
      person: { displayName: null, previousTitle: "Recipe Author", previousField: "Food Writing", yearsExperience: null },
      primary: { titleId: "content-manager", fit: "stretch", summary: "Your clear step-by-step writing is the groundwork for setting the briefs that AI drafts follow." },
      translations: [
        { before: "Listed the ingredients", evidence: joined, now: "Writing structured content briefs", explanation: "A precise ingredient list is a structured brief." },
        { before: "Wrote clear steps", evidence: "mash the bananas with a fork until mostly smooth", now: "Writing step-by-step instructions", explanation: "Clear steps carry over to instructions an AI can follow." },
        { before: "Gave a doneness test", evidence: "until a toothpick inserted in the center comes out clean", now: "Writing checks on finished output", explanation: "A doneness test is a check on the result." },
      ],
    };
    const evaluation = evaluateCareerMapOutput(JSON.stringify(answer), RECIPE);
    expect(evaluation).toMatchObject({ ok: false, code: "UNGROUNDED" });
    if (evaluation.ok) return;
    expect(evaluation.problems.join(" ")).toContain("is not an exact quote from the text");
    expect(evaluation.problems[0]).toContain("only 2 translation(s)");
  });

  test("short exact quotes still pass, cut from the input", () => {
    const answer = clone(HONEST_EXAMPLE_MAP);
    answer.translations[3] = { ...answer.translations[3], evidence: "Lifecycle email" };
    const evaluation = evaluateCareerMapOutput(JSON.stringify(answer), EXAMPLE_CAREER_MAP_INPUT);
    expect(evaluation.ok).toBe(true);
    if (!evaluation.ok) return;
    expect(evaluation.map.translations.map((row) => row.evidence)).toContain("Lifecycle email");
  });

  test("an exact quote is replaced by the person's own casing and punctuation from that line", () => {
    const answer = clone(HONEST_EXAMPLE_MAP);
    answer.translations[0] = { ...answer.translations[0], evidence: "planned 4 global game launches" };
    const evaluation = evaluateCareerMapOutput(JSON.stringify(answer), EXAMPLE_CAREER_MAP_INPUT);
    expect(evaluation.ok && evaluation.map.translations[0].evidence).toBe("Planned 4 global game launches");
  });
});

describe("3. years of experience only when the input states them", () => {
  test("kept when the input says it, in digits or words", () => {
    expect(groundYearsExperience("about 3 years", QA_TESTER)).toBe("about 3 years");
    expect(groundYearsExperience("three years", QA_TESTER)).toBe("three years");
    expect(groundYearsExperience("7 years", "Seven years of experience running support.")).toBe("7 years");
    expect(groundYearsExperience("about seven years", "I have 7 YEARS in support")).toBe("about seven years");
    expect(groundYearsExperience("10+ years", "10+ years in newsrooms")).toBe("10+ years");
    expect(groundYearsExperience("twenty-five years", "twenty five years of teaching")).toBe("twenty-five years");
  });

  test("dropped when worked out from dates or invented (the QA cases)", () => {
    expect(groundYearsExperience("about eight years", PARALEGAL)).toBeNull(); // dates 2016 to present
    expect(groundYearsExperience("about seven years", SUPPORT)).toBeNull(); // no dates at all
    expect(groundYearsExperience("about 5 years", SPANISH)).toBeNull(); // 2019 a la fecha
    expect(groundYearsExperience("2016-2026", PARALEGAL)).toBeNull();
    expect(groundYearsExperience("3 years", "I was a tester for 13 years")).toBeNull();
    expect(groundYearsExperience("a long time", QA_TESTER)).toBeNull();
    expect(groundYearsExperience(null, QA_TESTER)).toBeNull();
  });

  test("the engine applies it: an invented duration comes back null, the map still passes", () => {
    const answer = clone(paralegalAnswer());
    answer.person.yearsExperience = "about 8 years";
    const evaluation = evaluateCareerMapOutput(JSON.stringify(answer), PARALEGAL);
    expect(evaluation.ok && evaluation.map.person.yearsExperience).toBeNull();
  });

  test("years the input does not state are a problem in the prose too", async () => {
    expect(inventedYears("With about seven years of support work, you are close.", SUPPORT)).toEqual(["seven years"]);
    expect(inventedYears("Your years of support work carry over.", SUPPORT)).toEqual([]);
    const answer = clone(paralegalAnswer());
    answer.primary.summary = "About eight years of document review are the groundwork for running AI-assisted review.";
    const calls = mockOpenAi(answer, paralegalAnswer());
    const { map } = await generateCareerMap({ inputText: PARALEGAL });
    expect(map.primary.summary).toBe(paralegalAnswer().primary.summary);
    expect(calls[1].input).toContain('primary.summary said "eight years", a number of years the text does not state');
  });

  test("the prompt no longer asks the model to add up dates", () => {
    const prompt = buildCareerMapPrompt({ inputText: PARALEGAL });
    expect(prompt).not.toContain("date ranges you can add up");
    expect(prompt).toContain("only when the text itself states the duration in years");
    expect(prompt).toContain("Never add up dates or date ranges.");
  });
});

describe("4. the map never says the person already does AI work", () => {
  const flagged = [
    "You run AI-assisted legal review and drafting workflows for litigation",
    "Runs AI-assisted legal document review workflows",
    "Leads AI-assisted customer support teams.",
    "Monitors and triages AI-handled support escalations.",
    "You lead AI-assisted customer support teams.",
    "You create AI-driven marketing content for brands.",
    "Your templates are now enhanced with AI generative tools.",
    "Brand templates, now enhanced with AI.",
    "Your work is now AI-assisted.",
    "Your recruiting work is now powered by AI sourcing.",
    "You already use generative tools to produce assets.",
    "You've already built AI workflows for your team.",
    "You're using AI to screen candidates every week.",
  ];
  const direction = [
    "Your document review is the groundwork for running AI-assisted review.",
    "This carries over to building AI support workflows.",
    "A page that shows how you would run AI-assisted review for a litigation team.",
    "Fits if you would rather move repeatable work onto AI workflows.",
    "You run the support team, which is the groundwork for AI support operations.",
    "You will build your first AI workflow in week one.",
    "Paste 10 or more deposition summaries you wrote.",
    "You already know what on-voice sounds like, which is what a prompt needs.",
    "Builds on your review work: AI review tools need someone who knows a complete set.",
    "Owns regression suites and release gates.",
  ];

  test.each(flagged)("flags: %s", (text) => {
    expect(impliesCurrentAiWork(text, PARALEGAL)).toBe(true);
    expect(findCurrentAiClaim(`A neutral first sentence. ${text}`, SUPPORT)).toBe(text.trim());
  });

  test.each(direction)("does not flag: %s", (text) => {
    expect(impliesCurrentAiWork(text, PARALEGAL)).toBe(false);
  });

  test("a résumé that mentions AI is not punished", () => {
    const withAi = `${PARALEGAL}\n- Used ChatGPT to draft first-pass deposition summaries for attorney review.`;
    for (const text of flagged) expect(impliesCurrentAiWork(text, withAi)).toBe(false);
    const answer = clone(paralegalAnswer());
    answer.primary.summary = "You already use AI to draft deposition summaries, and your review work is the groundwork for running it for a whole team.";
    expect(evaluateCareerMapOutput(JSON.stringify(answer), withAi).ok).toBe(true);
  });

  test("the QA paralegal answer is retried with a specific instruction, then accepted", async () => {
    const bad = clone(paralegalAnswer());
    bad.proofPlan.site.summary = "You run AI-assisted legal review and drafting workflows for litigation.";
    const calls = mockOpenAi(bad, paralegalAnswer());
    const { map } = await generateCareerMap({ inputText: PARALEGAL });
    expect(map.proofPlan.site.summary.startsWith("A page that shows")).toBe(true);
    expect(calls).toHaveLength(2);
    expect(calls[1].input).toContain("proofPlan.site.summary says or implies the person already does AI work");
    expect(calls[1].input).toContain('Rewrite it as direction, e.g. \\"Your X is the groundwork for Y\\"'.replace(/\\"/g, '"'));
    expect(calls[1].input).toContain('proofPlan.site.summary must describe what the page will show and start with "A page that shows".');
  });

  test("a claim that survives the retry fails the map with its path", async () => {
    const bad = clone(paralegalAnswer());
    bad.primary.summary = "You run AI-assisted legal review and drafting workflows for litigation.";
    mockOpenAi(bad, bad);
    await expect(generateCareerMap({ inputText: PARALEGAL })).rejects.toThrow("CAREER_MAP_INVALID_OUTPUT:primary.summary");
  });

  test("explanations, reasons and every proof plan field are checked", () => {
    const cases: Array<[string, (answer: ReturnType<typeof paralegalAnswer>) => void]> = [
      ["translations.1.explanation", (answer) => (answer.translations[1].explanation = "Your drafting work is now enhanced with AI.")],
      ["alternates.0.reason", (answer) => (answer.alternates[0].reason = "Fits if you like operations. You already use AI tools for deadlines.")],
      ["proofPlan.model.summary", (answer) => (answer.proofPlan.model.summary = "Paste 10 summaries. You use AI to draft them today.")],
      ["proofPlan.buildLog.summary", (answer) => (answer.proofPlan.buildLog.summary = "You run AI-assisted review, and this post shows it.")],
    ];
    for (const [path, mutate] of cases) {
      const answer = clone(paralegalAnswer());
      mutate(answer);
      expect(evaluateCareerMapOutput(JSON.stringify(answer), PARALEGAL)).toMatchObject({ ok: false, code: path });
    }
  });

  test('a site summary that does not start with "A page that shows" is a problem, not rewritten', () => {
    const answer = clone(paralegalAnswer());
    answer.proofPlan.site.summary = "Your public page with the review work above.";
    const evaluation = evaluateCareerMapOutput(JSON.stringify(answer), PARALEGAL);
    expect(evaluation).toMatchObject({ ok: false, code: "proofPlan.site.summary" });
  });

  test("the prompt asks for gerunds, direction and the two prefixes", () => {
    const prompt = buildCareerMapPrompt({ inputText: PARALEGAL });
    // 2026-12-10: `now` is in posting wording, with no AI word or leadership verb the quote lacks.
    expect(prompt).toContain('translations[].now names where that work goes, in the wording postings use now, as a gerund phrase of 3 to 7 words, e.g. "Planning go-to-market launches"');
    expect(prompt).toContain("It never states something about the person");
    expect(prompt).toContain("No AI word (AI, machine learning, LLM, prompts, generative...) unless the quoted line has one.");
    expect(prompt).toContain("must never say or imply that the person already uses AI, already holds a new title or already does the new work, unless the text itself says so");
    expect(prompt).toContain('write "owns", "leads", "heads" or "manages" only if the quote says so');
    expect(prompt).toContain('site.summary describes what the page WILL show and starts with "A page that shows"');
    expect(prompt).toContain('model.summary starts with "Paste"');
    expect(prompt).not.toContain("present-tense verb phrase naming");
  });
});

describe("5. source words", () => {
  test("only an upload is a résumé", () => {
    expect(careerMapSourceWords("upload").noun).toBe("your résumé");
    expect(careerMapSourceWords("paste").noun).toBe("what you wrote");
    expect(careerMapSourceWords("describe")).toEqual({
      noun: "what you wrote",
      drawn: "drawn from what you wrote",
      fromLabel: "From what you wrote",
      gapsHeading: "What you wrote doesn't show yet",
    });
  });

  test("the Describe tab sends source describe (the QA walker clicked a button that does not exist)", () => {
    const input = readFileSync(path.join(root, "apps/web/components/career-map/career-map-input.tsx"), "utf8");
    expect(input).toContain('{ id: "describe", label: "Describe your last job" }');
    expect(input).toContain("onChange={() => chooseMode(entry.id)}");
    expect(input).toContain("void generate(text, mode);");
    const walker = readFileSync(path.join(root, "thoughts/shared/qa/2026-11-26-synthetic/walk2.js"), "utf8");
    expect(walker).toContain('label[for="career-map-mode-describe"]');
    expect(walker).not.toContain("getByRole('button', { name: /describe/i })");
  });
});

describe("6. no invented neighbour stops", () => {
  test("neighbours from the model are dropped and the prompt no longer asks for them", () => {
    const answer = { ...clone(paralegalAnswer()), neighbors: ["Legal Assistant", "Litigation Support Specialist"] };
    const evaluation = evaluateCareerMapOutput(JSON.stringify(answer), PARALEGAL);
    expect(evaluation.ok && evaluation.map.neighbors).toEqual([]);
    expect(buildCareerMapPrompt({ inputText: PARALEGAL })).not.toMatch(/neighbou?rs/i);
  });

  test("stored maps with or without neighbours still parse", () => {
    expect(careerMapSchema.safeParse(EXAMPLE_CAREER_MAP).success).toBe(true);
    const withoutField = clone(EXAMPLE_CAREER_MAP) as Partial<CareerMap>;
    delete withoutField.neighbors;
    const parsed = careerMapSchema.safeParse(withoutField);
    expect(parsed.success && parsed.data.neighbors).toEqual([]);
  });
});

describe("8. share image title fits with a margin", () => {
  test("every catalog title ends well inside the right edge", () => {
    const limit = CAREER_MAP_OG_SIZE.width - CAREER_MAP_OG_TITLE_RIGHT_MARGIN;
    for (const entry of CAREER_MAP_TITLES) {
      expect(estimateCareerMapOgTitleRight(entry.title), entry.title).toBeLessThanOrEqual(limit);
    }
  });

  test("long titles step down; the longest catalog title gets the smallest size", () => {
    const longest = [...CAREER_MAP_TITLES].sort((a, b) => b.title.length - a.title.length)[0].title;
    // Since 2026-12-10 the catalog is posted job titles; the longest is read from it, not coined.
    expect(longest.length).toBeGreaterThanOrEqual("Revenue Operations Automation Lead".length - 4);
    expect(careerMapOgTitleSize(longest)).toBeLessThanOrEqual(careerMapOgTitleSize("Legal AI Operations Specialist"));
    expect(careerMapOgTitleSize("Revenue Operations Automation Lead")).toBe(54);
    expect(careerMapOgTitleSize("Legal AI Operations Specialist")).toBeLessThan(76);
    expect(careerMapOgTitleSize("AI Engineer")).toBe(88);
    // QA measured the paralegal image ending at x~1122 of 1200; now it ends far sooner.
    expect(estimateCareerMapOgTitleRight("Legal AI Operations Specialist")).toBeLessThan(1000);
  });
});

describe("9. other-language input", () => {
  test("the prompt makes the mixed language deliberate", () => {
    expect(buildCareerMapPrompt({ inputText: SPANISH })).toContain(
      "LANGUAGE: quotes (evidence) stay exactly as written, in the original language of the text. Everything else is written in English, even when the text is in another language.",
    );
  });
});
