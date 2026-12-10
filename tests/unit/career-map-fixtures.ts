import { EXAMPLE_CAREER_MAP, type CareerMap, type GeneratedCareerMap } from "@aitutor/shared";

/**
 * A model answer for EXAMPLE_CAREER_MAP_INPUT that follows the honesty rules,
 * used wherever a test needs the model to return a map that passes validation
 * as is.
 *
 * EXAMPLE_CAREER_MAP itself stays the fictional, finished showcase, so it
 * says "7 years" and has neighbours; the engine would now trim those in a real
 * answer: no years the input does not state and no neighbours. Since
 * 2026-12-10 it uses live role families (real posted titles), carries
 * postedTitle and moveType as the engine sets them, and no model-written
 * search queries.
 */
export const HONEST_EXAMPLE_MAP: GeneratedCareerMap = {
  ...EXAMPLE_CAREER_MAP,
  person: { ...EXAMPLE_CAREER_MAP.person, yearsExperience: null },
  proofPlan: {
    ...EXAMPLE_CAREER_MAP.proofPlan,
    site: {
      headline: EXAMPLE_CAREER_MAP.proofPlan.site.headline,
      summary: "A page that shows your title, the four translations above and room for your first project.",
    },
  },
  neighbors: [],
};

/**
 * A map stored before 2026-12-10: coined title ids (two of them retired),
 * model-written search queries, no postedTitle or moveType, present-tense
 * `now` phrases. Reads never re-validate, so this is what an old row looks like.
 */
export const LEGACY_STORED_MAP: CareerMap = {
  person: { displayName: "Maya Ortiz", previousTitle: "Senior Marketing Manager", previousField: "Game Studio", yearsExperience: "7 years" },
  primary: {
    titleId: "gtm-engineer",
    fit: "strong",
    summary: "Seven years of launch planning, lifecycle email and community work map to the job of building the systems that run a go-to-market team.",
    whatCounted: ["Planned 4 global game launches", "Ran paid campaigns on 6 ad networks"],
    searchQueries: [
      { query: "GTM Engineer marketing automation", linkedinUrl: "https://www.linkedin.com/jobs/search/?keywords=GTM%20Engineer", indeedUrl: "https://www.indeed.com/jobs?q=GTM%20Engineer" },
      { query: "Growth Automation Engineer gaming", linkedinUrl: "https://www.linkedin.com/jobs/search/?keywords=Growth", indeedUrl: "https://www.indeed.com/jobs?q=Growth" },
    ],
  },
  alternates: [
    { titleId: "lifecycle-automation-lead", fit: "strong", reason: "Fits if you would rather own retention and email than the whole launch.", whatCounted: ["Wrote player emails to 12M players"] },
    { titleId: "ai-content-strategist", fit: "good", reason: "Fits if you want to stay closest to writing. Less systems work, more editorial judgment." },
    { titleId: "conversation-designer", fit: "good", reason: "Fits if you want to design how player-facing assistants handle questions, tone and escalations." },
  ],
  translations: [
    { before: "Planned 4 global game launches", evidence: "Planned 4 global game launches", now: "Builds AI launch workflows", explanation: "A launch plan is a sequence of briefs, assets and approvals." },
    { before: "Wrote player emails to 12M players", evidence: "Wrote player emails to 12M players", now: "Writes brand-voice prompts", explanation: "You already know what on-voice sounds like." },
  ],
  gaps: [
    { gap: "A workflow that runs without you, built in an automation tool", closeWith: "Automate one launch task end to end and write up how it works." },
    { gap: "Anything public. Nothing in your résumé links to work a stranger can open.", closeWith: "Publish your site and your first build log post." },
  ],
  proofPlan: {
    site: { headline: "Go-to-market engineer for game studios", summary: "A public page with your new title, the four translations above and room for your first project." },
    model: { name: "maya-voice", sampleType: "launch emails", summary: "Paste 10 or more emails you wrote." },
    buildLog: { firstPostTitle: "I turned our launch checklist into one agent workflow", summary: "Your first post: the brief, the workflow and what broke." },
  },
  neighbors: ["Community Manager", "Producer", "QA Tester"],
};
