import { EXAMPLE_CAREER_MAP, type GeneratedCareerMap } from "@aitutor/shared";

/**
 * A model answer for EXAMPLE_CAREER_MAP_INPUT that follows the 2026-12-08
 * honesty rules, used wherever a test needs the model to return a map that
 * passes validation as is.
 *
 * EXAMPLE_CAREER_MAP itself stays the fictional, finished showcase (Maya after
 * she built her proof), so it says "Seven years", "Builds AI launch workflows"
 * and has neighbours; the engine would now reject or trim those in a real
 * answer: no years the input does not state, gerund "now" phrases, a site
 * summary that starts with "A page that shows", and no neighbours.
 */
export const HONEST_EXAMPLE_MAP: GeneratedCareerMap = {
  ...EXAMPLE_CAREER_MAP,
  person: { ...EXAMPLE_CAREER_MAP.person, yearsExperience: null },
  primary: {
    ...EXAMPLE_CAREER_MAP.primary,
    summary: "Your launch planning, lifecycle email and community work are the groundwork for building the systems that run a go-to-market team.",
  },
  translations: [
    { ...EXAMPLE_CAREER_MAP.translations[0], now: "Building AI launch workflows" },
    { ...EXAMPLE_CAREER_MAP.translations[1], now: "Writing brand-voice prompts" },
    { ...EXAMPLE_CAREER_MAP.translations[2], now: "Designing community agents" },
    {
      ...EXAMPLE_CAREER_MAP.translations[3],
      now: "Running creative testing pipelines",
      explanation: "Generating, tagging and reading out ad variants is a pipeline someone has to design. Your campaign work is the groundwork for it.",
    },
  ],
  proofPlan: {
    ...EXAMPLE_CAREER_MAP.proofPlan,
    site: {
      headline: EXAMPLE_CAREER_MAP.proofPlan.site.headline,
      summary: "A page that shows your new title, the four translations above and room for your first project.",
    },
  },
  neighbors: [],
};
