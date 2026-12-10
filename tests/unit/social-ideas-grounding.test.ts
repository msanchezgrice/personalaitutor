import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { generateProfileOgSvg, getFamily } from "@aitutor/shared";
import {
  buildSocialIdeasPrompt,
  careerMapSocialContext,
  findUngroundedSocialClaims,
  learnerCurrentTitle,
  socialDraftTemplateText,
  type SocialIdeasContext,
} from "../../apps/web/lib/social-ideas";

const URL = "https://example.com/u/sam";

function context(overrides: Partial<SocialIdeasContext> = {}): SocialIdeasContext {
  return {
    targetUrl: URL,
    currentTitle: "Billing Specialist",
    targetTitle: "Medical Coder",
    moveTypeLabel: "Next step",
    vocabulary: [{ postedAs: "Code encounters with AI-assisted coding tools", expectedTools: ["3M CodeFinder"] }],
    typicalGaps: ["CPC certification"],
    goals: ["Move into coding"],
    tools: ["Excel"],
    project: {
      title: "Denial reason tracker",
      description: "A sheet that sorts 40 denial codes by cause.",
      state: "built",
      buildLog: ["Added the 12 most common CARC codes."],
    },
    buildLogPosts: [{ title: "What I learned about claim denials", summary: "Notes from week two." }],
    newsHooks: [{ headline: "CMS cuts prior authorization wait to 7 days", source: "Healthcare Dive", url: "https://x.test/1" }],
    ...overrides,
  };
}

describe("social post prompt inputs", () => {
  test("uses the map's posted title, move type, family vocabulary, gaps, build log and news hooks", () => {
    const prompt = buildSocialIdeasPrompt(context());
    expect(prompt).toContain('Their current or most recent title: "Billing Specialist"');
    expect(prompt).toContain('working toward the title "Medical Coder" (next step)');
    expect(prompt).toContain("Code encounters with AI-assisted coding tools (postings expect: 3M CodeFinder)");
    expect(prompt).toContain("- CPC certification");
    expect(prompt).toContain("Build log post they wrote: What I learned about claim denials - Notes from week two.");
    expect(prompt).toContain("Project: Denial reason tracker (state: built)");
    expect(prompt).toContain("CMS cuts prior authorization wait to 7 days (Healthcare Dive)");
    expect(prompt).toContain(`Include this URL exactly once in each post: ${URL}`);
  });

  test("never sends skill scores, learning-path names or 'verified' as a claim", () => {
    const prompt = buildSocialIdeasPrompt(context());
    expect(prompt).not.toMatch(/\d+%/);
    for (const pathName of ["Product Management", "Marketing & SEO", "Sales / RevOps", "Operations (Ops)", "AI Builder"]) {
      expect(prompt).not.toContain(pathName);
    }
    expect(prompt).toContain('Never use the word "verified"');
  });

  test("with no title the prompt says to state none; a strict retry adds the stricter rule", () => {
    const prompt = buildSocialIdeasPrompt(context({ currentTitle: null }), { strict: true });
    expect(prompt).toContain("They gave no title. Do not state any job title for them.");
    expect(prompt).toContain("STRICT RETRY");
  });

  test("map context comes from the catalog family; the real title from the map, else a non-legacy headline", () => {
    const family = getFamily("medical-coder")!;
    const mapContext = careerMapSocialContext({
      person: { previousTitle: "Billing Specialist" },
      primary: { titleId: "medical-coder", moveType: "next_step" },
      alternates: [],
    } as never);
    expect(mapContext.previousTitle).toBe("Billing Specialist");
    expect(mapContext.typicalGaps).toEqual([...family.typicalGaps]);
    expect(mapContext.vocabulary[0]?.postedAs).toBe(family.taskVocabulary[0]?.postedAs);
    expect(mapContext.targetTitle).toBeTruthy();
    expect(careerMapSocialContext(null).targetTitle).toBeNull();

    expect(learnerCurrentTitle({ mapPreviousTitle: "Billing Specialist", headline: "Coder" })).toBe("Billing Specialist");
    expect(learnerCurrentTitle({ headline: "AI Builder" })).toBeNull();
    expect(learnerCurrentTitle({ headline: "Office Manager" })).toBe("Office Manager");
  });
});

describe("grounding check", () => {
  test("a post that only uses the evidence passes", () => {
    const text = `I'm a billing specialist working toward medical coding. I built a denial reason tracker that sorts 40 denial codes by cause. ${URL}`;
    expect(findUngroundedSocialClaims(text, context())).toEqual([]);
  });

  test("rejects the target title stated as held", () => {
    for (const text of [
      "I'm a Medical Coder now and I love it.",
      "As a medical coder, I see this every day.",
      "My new role as Medical Coder starts Monday.",
      "I am now a medical coder.",
    ]) {
      expect(findUngroundedSocialClaims(text, context()), text).toContain("held-title:Medical Coder");
    }
    expect(findUngroundedSocialClaims("I'm working toward a medical coder role.", context())).toEqual([]);
  });

  test("rejects a number that is not in the evidence or a news hook", () => {
    expect(findUngroundedSocialClaims("My tracker cut denials by 35%.", context())).toEqual(["number:35"]);
    expect(findUngroundedSocialClaims("CMS says prior authorization now takes 7 days.", context())).toEqual([]);
    // Numbers inside the URL do not count.
    expect(findUngroundedSocialClaims("See https://example.com/u/sam/2026", context())).toEqual([]);
  });

  test("rejects the word verified", () => {
    expect(findUngroundedSocialClaims("My verified build log is up.", context())).toEqual(["verified"]);
  });
});

describe("no unconditional 'verified' claims", () => {
  test("template drafts follow the project state and never say verified", () => {
    expect(socialDraftTemplateText({ title: "Denial tracker", state: "built" })).toBe(
      "I built Denial tracker. My notes and files are on my build page.",
    );
    expect(socialDraftTemplateText({ title: "Denial tracker", state: "planned" })).toBe(
      "I'm working on Denial tracker. My progress notes are on my build page.",
    );
    expect(socialDraftTemplateText(null)).toBe("I'm keeping a public log of what I'm learning and building.");
  });

  test("runtime, memory store and OG text carry no 'Verified' marketing claim", () => {
    const runtime = readFileSync(path.resolve(process.cwd(), "apps/web/lib/runtime.ts"), "utf8");
    const store = readFileSync(path.resolve(process.cwd(), "packages/shared/src/store.ts"), "utf8");
    const browser = readFileSync(path.resolve(process.cwd(), "apps/web/public/gemini-runtime.js"), "utf8");
    for (const source of [runtime, store]) {
      expect(source).not.toContain("Platform Verified");
      expect(source).not.toContain("System-Verified");
    }
    expect(browser).not.toContain("CAREER_PATH_NAMES");
    expect(browser).not.toContain("Relevance: ");
  });

  test("the profile OG image says 'Proof of work'", () => {
    const svg = String(generateProfileOgSvg({ name: "Sam", handle: "sam", headline: "Billing Specialist", status: "Building" }));
    expect(svg).toContain("Proof of work");
    expect(svg).not.toMatch(/verified/i);
  });
});
