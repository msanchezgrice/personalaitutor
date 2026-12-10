import { BROAD_CAREER_MAP_TITLES } from "./career-taxonomy-research";
import type { CareerMapTitle } from "./career-map";

/**
 * The retired title lists (2026-11-25 .. 2026-12-09): 33 coined "core" titles
 * plus the 50 broad roles of career-taxonomy-research.ts, 83 ids in all.
 *
 * Stored maps can hold any of these ids. They are never offered for new maps;
 * the role-family catalog (./career-catalog) resolves each one to a live
 * family through `legacyIds`, and keeps the old display title here so an old
 * map can say "'X' is shown as 'Y'". This module has no dependency on
 * career-map.ts or career-catalog at runtime (type imports only), so both can
 * import it without a cycle.
 */

export const LEGACY_CORE_CAREER_MAP_TITLES: readonly CareerMapTitle[] = [
  // Growth
  { id: "gtm-engineer", title: "Go-to-Market Engineer", line: "growth", blurb: "Builds the automated workflows a marketing and sales team runs on: launches, outreach, enrichment and reporting.", careerPathId: "marketing-seo" },
  { id: "lifecycle-automation-lead", title: "Lifecycle Automation Lead", line: "growth", blurb: "Owns email, in-app and retention messaging as a system of AI-drafted, human-reviewed flows.", careerPathId: "marketing-seo" },
  { id: "ai-content-strategist", title: "AI Content Strategist", line: "growth", blurb: "Sets the briefs, voice rules and review steps that turn AI drafts into publishable content.", careerPathId: "marketing-seo" },
  { id: "creative-ops-engineer", title: "Creative Ops Engineer", line: "growth", blurb: "Runs the pipeline that generates, tags and tests ad and creative variants at volume.", careerPathId: "marketing-seo" },
  { id: "revops-automation-lead", title: "Revenue Operations Automation Lead", line: "growth", blurb: "Automates the pipeline, forecasting and handoff work between sales, marketing and success.", careerPathId: "sales-revops" },
  { id: "ai-sales-engineer", title: "AI Sales Engineer", line: "growth", blurb: "Shows buyers how an AI product fits their workflow and builds the proof-of-concept that closes the deal.", careerPathId: "sales-revops" },
  { id: "ai-community-lead", title: "AI Community Lead", line: "growth", blurb: "Runs a community with AI agents handling answers, moderation and escalation under human rules.", careerPathId: "customer-support" },
  // Product
  { id: "ai-product-manager", title: "AI Product Manager", line: "product", blurb: "Decides what an AI feature should do, how it is evaluated and when it is good enough to ship.", careerPathId: "product-management" },
  { id: "agent-ops-lead", title: "Agent Operations Lead", line: "product", blurb: "Keeps a fleet of AI agents working: monitors runs, fixes failures and tunes instructions.", careerPathId: "operations" },
  { id: "forward-deployed-engineer", title: "Forward-Deployed Engineer", line: "product", blurb: "Sits with a customer and builds the AI workflow that solves their specific problem.", careerPathId: "software-engineering" },
  { id: "ai-solutions-architect", title: "AI Solutions Architect", line: "product", blurb: "Designs how models, data and existing systems fit together for a business use case.", careerPathId: "software-engineering" },
  { id: "conversation-designer", title: "Conversation Designer", line: "product", blurb: "Designs how an AI assistant talks: its flows, tone, guardrails and handoffs to people.", careerPathId: "customer-support" },
  { id: "ai-product-designer", title: "AI Product Designer", line: "product", blurb: "Designs interfaces where part of the product is a model, including what happens when it is wrong.", careerPathId: "branding-design" },
  { id: "ai-engineer", title: "AI Engineer", line: "product", blurb: "Builds product features on top of language models: prompts, retrieval, tools and evaluation.", careerPathId: "software-engineering" },
  // Evals
  { id: "model-evaluator", title: "Model Evaluator", line: "evals", blurb: "Writes the test cases and grading rules that show whether an AI system is right, and where it fails.", careerPathId: "quality-assurance" },
  { id: "ai-quality-lead", title: "AI Quality Lead", line: "evals", blurb: "Owns quality for an AI product: regression suites, release gates and failure triage.", careerPathId: "quality-assurance" },
  { id: "ai-trainer", title: "AI Trainer", line: "evals", blurb: "Teaches models a domain by writing, rating and correcting examples as a subject expert.", careerPathId: "quality-assurance" },
  { id: "ai-environment-designer", title: "AI Environment Designer", line: "evals", blurb: "Designs the tasks, rules and scoring that AI agents are trained and tested in.", careerPathId: "product-management" },
  { id: "annotation-program-lead", title: "Annotation Program Lead", line: "evals", blurb: "Runs the people and guidelines that produce labeled data a model can be trusted on.", careerPathId: "operations" },
  { id: "ai-policy-analyst", title: "AI Policy and Safety Analyst", line: "evals", blurb: "Defines what an AI system must not do and checks that it holds under pressure.", careerPathId: "operations" },
  // Operations
  { id: "ai-operations-lead", title: "AI Operations Lead", line: "operations", blurb: "Finds the repeatable work in a team and moves it onto AI workflows with clear owners.", careerPathId: "operations" },
  { id: "ai-automation-specialist", title: "AI Automation Specialist", line: "operations", blurb: "Builds and maintains the no-code and low-code automations a business runs every day.", careerPathId: "operations" },
  { id: "knowledge-ops-lead", title: "Knowledge Operations Lead", line: "operations", blurb: "Keeps the documents an AI assistant answers from accurate, current and well structured.", careerPathId: "customer-support" },
  { id: "ai-support-ops-lead", title: "AI Support Operations Lead", line: "operations", blurb: "Runs customer support where AI answers first and people handle what it should not.", careerPathId: "customer-support" },
  { id: "ai-talent-partner", title: "AI Talent Partner", line: "operations", blurb: "Recruits with AI sourcing and screening tools while keeping the judgment calls human.", careerPathId: "human-resources" },
  { id: "ai-enablement-lead", title: "AI Enablement Lead", line: "operations", blurb: "Gets a workforce using AI well: training, playbooks, policies and measured adoption.", careerPathId: "human-resources" },
  { id: "legal-ai-ops-specialist", title: "Legal AI Operations Specialist", line: "operations", blurb: "Runs AI-assisted review and drafting for a legal team, with checks a lawyer can sign off on.", careerPathId: "operations" },
  { id: "finance-automation-analyst", title: "Finance Automation Analyst", line: "operations", blurb: "Automates reconciliation, reporting and close work, and audits what the automation produces.", careerPathId: "operations" },
  // Creative
  { id: "ai-art-director", title: "AI Art Director", line: "creative", blurb: "Sets the visual direction and curates generative output so a brand or game keeps one look.", careerPathId: "branding-design" },
  { id: "generative-brand-designer", title: "Generative Brand Designer", line: "creative", blurb: "Builds brand systems, style references and prompts that produce on-brand assets at volume.", careerPathId: "branding-design" },
  { id: "ai-video-producer", title: "AI Video Producer", line: "creative", blurb: "Produces video with generative tools: scripts, shots, edits and the review that keeps it accurate.", careerPathId: "branding-design" },
  { id: "ai-technical-artist", title: "AI Technical Artist", line: "creative", blurb: "Connects generative tools to an art pipeline so assets arrive in the right format and style.", careerPathId: "branding-design" },
  { id: "ai-narrative-designer", title: "AI Narrative Designer", line: "creative", blurb: "Writes the characters, lore and guardrails that AI-driven dialogue and stories run on.", careerPathId: "product-management" },
] as const;

/** Every legacy title, in the old catalog order: 33 core + 50 broad (83). */
export const LEGACY_CAREER_MAP_TITLES: readonly CareerMapTitle[] = [...LEGACY_CORE_CAREER_MAP_TITLES, ...BROAD_CAREER_MAP_TITLES];

export const LEGACY_CAREER_MAP_TITLE_IDS: readonly string[] = LEGACY_CAREER_MAP_TITLES.map((entry) => entry.id);

const LEGACY_BY_ID = new Map(LEGACY_CAREER_MAP_TITLES.map((entry) => [entry.id, entry] as const));

/** The old catalog entry for an id, exactly as it was (coined title included), or null. */
export function getLegacyCareerMapTitle(id: string): CareerMapTitle | null {
  return LEGACY_BY_ID.get(id) ?? null;
}
