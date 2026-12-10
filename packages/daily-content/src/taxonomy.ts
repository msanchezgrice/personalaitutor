import {
  CAREER_FIELDS,
  CAREER_PATHS,
  CAREER_ROLE_FAMILIES,
  displayHeadline,
  type CareerField,
} from "@aitutor/shared";
import { uniquePhrases } from "./phrases";

/**
 * Career taxonomy mapping (rebuild Phase 3.1).
 *
 * MyDailyDownload ranked briefings against 15 flat career categories
 * (`newsletter-backend/config.py:27-43`). MAST has 9 career paths
 * (`packages/shared/src/matrix.ts`). This module maps the 15 MDD careers onto
 * the 9 MAST paths and merges/adapts each career's `search_terms` so the
 * ranking stage (keyword overlap) works per MAST path.
 *
 * The mapping is written as data so it is auditable and testable:
 * - every MDD career id appears exactly once (either mapped to a MAST path or
 *   explicitly retired with a reason),
 * - every MAST path has at least one non-empty search-term set.
 */

export type MddCareerMapping = {
  mddId: string;
  mddName: string;
  /** Original MDD search_terms, verbatim from config.py. */
  mddSearchTerms: string;
  /** MAST career path id this career folds into, or null when retired. */
  mastPathId: string | null;
  /** Why a career is retired instead of mapped (required when mastPathId is null). */
  retiredReason?: string;
};

export const MDD_CAREER_MAPPINGS: MddCareerMapping[] = [
  {
    mddId: "product-management",
    mddName: "Product Manager",
    mddSearchTerms: "AI product management, AI roadmap tools, product analytics AI",
    mastPathId: "product-management",
  },
  {
    mddId: "entrepreneurship",
    mddName: "Entrepreneurship",
    mddSearchTerms: "AI startups, founder AI tools, AI business",
    mastPathId: "product-management",
  },
  {
    mddId: "marketing",
    mddName: "Marketing",
    mddSearchTerms: "AI marketing tools, generative AI advertising, AI content marketing",
    mastPathId: "marketing-seo",
  },
  {
    mddId: "content-creation",
    mddName: "Content Creation",
    mddSearchTerms: "AI content creation, video AI, AI writing tools",
    mastPathId: "marketing-seo",
  },
  {
    mddId: "design",
    mddName: "Design",
    mddSearchTerms: "AI design tools, generative design, AI UX",
    mastPathId: "branding-design",
  },
  {
    mddId: "sales",
    mddName: "Sales",
    mddSearchTerms: "AI sales tools, AI prospecting, sales automation AI",
    mastPathId: "sales-revops",
  },
  {
    mddId: "customer-success",
    mddName: "Customer Success",
    mddSearchTerms: "AI customer success, support automation, AI CRM",
    mastPathId: "customer-support",
  },
  {
    mddId: "operations",
    mddName: "Operations",
    mddSearchTerms: "AI operations, workflow automation, RPA AI",
    mastPathId: "operations",
  },
  {
    mddId: "consulting",
    mddName: "Consulting",
    mddSearchTerms: "AI consulting, enterprise AI, digital transformation AI",
    mastPathId: "operations",
  },
  {
    mddId: "finance",
    mddName: "Finance",
    mddSearchTerms: "AI finance tools, fintech AI, accounting automation",
    mastPathId: "operations",
  },
  {
    mddId: "hr-people",
    mddName: "HR & People",
    mddSearchTerms: "AI HR tools, recruiting AI, people analytics",
    mastPathId: "human-resources",
  },
  {
    mddId: "engineering",
    mddName: "Engineering",
    mddSearchTerms: "AI coding tools, developer AI, AI DevOps",
    mastPathId: "software-engineering",
  },
  {
    mddId: "data-science",
    mddName: "Data Science",
    mddSearchTerms: "AI data science, ML tools, AI analytics",
    mastPathId: "software-engineering",
  },
  {
    mddId: "legal",
    mddName: "Legal",
    mddSearchTerms: "AI legal tools, legal tech AI, contract AI",
    mastPathId: null,
    retiredReason: "MAST has no legal career path; vertical retired with the MDD brand.",
  },
  {
    mddId: "healthcare",
    mddName: "Healthcare",
    mddSearchTerms: "AI healthcare, medical AI, health tech",
    mastPathId: null,
    retiredReason: "MAST has no healthcare career path; vertical retired with the MDD brand.",
  },
];

/**
 * Extra search terms per MAST path. Two purposes:
 * - paths with no direct MDD ancestor (quality-assurance) get adapted terms
 *   derived from the path's matrix.ts modules/tools,
 * - merged paths get connective vocabulary so both ancestors keep ranking.
 */
const MAST_PATH_EXTRA_TERMS: Record<string, string> = {
  "product-management": "PRD generation, synthetic user research, product discovery AI",
  "marketing-seo": "programmatic SEO, AI keyword clustering, copywriting agents, bulk content generation",
  "branding-design": "image synthesis, Midjourney, Stable Diffusion, vector generation, brand identity AI",
  "quality-assurance":
    "AI testing tools, test automation AI, QA automation, LLM evaluation, visual regression testing, edge case discovery, Playwright AI, software quality AI",
  "sales-revops": "lead scoring AI, revenue operations, data enrichment, cold outreach personalization",
  "customer-support": "AI ticket routing, RAG retrieval support, chatbot deflection, sentiment detection",
  operations: "OCR document processing, intelligent data extraction, business process automation",
  "human-resources": "interview automation, candidate screening AI, HR copilot, talent intelligence",
  "software-engineering": "coding agents, Cursor IDE, GitHub Copilot, RAG pipelines, prompt engineering, LLM APIs",
};

export type BriefingCategoryKind = "path" | "field" | "general";

/**
 * One briefing category. `id` is the `daily_briefings.career_path_id` key:
 * a learning-path id ("marketing-seo"), a field key ("field:marketing") or
 * "general". `phrases` is the whole-phrase list the ranking filter uses
 * (see phrases.ts); a story with no phrase match is dropped.
 */
export type BriefingCategory = {
  id: string;
  name: string;
  kind: BriefingCategoryKind;
  /** The catalog field for field categories, and the home field of a learning path. */
  fieldId?: CareerField;
  phrases: string[];
  /** Comma-joined phrases (kept for older callers and prompts). */
  searchTerms: string;
  /** MDD career ids merged into this path (provenance; empty for fields). */
  mddSources: string[];
};

/** Kept name: path categories are briefing categories of kind "path". */
export type CareerPathCategory = BriefingCategory;

export const FIELD_BRIEFING_PREFIX = "field:";
export const GENERAL_BRIEFING_ID = "general";

export function fieldBriefingKey(fieldId: string): string {
  return `${FIELD_BRIEFING_PREFIX}${fieldId}`;
}

/** "field:marketing" -> "marketing" when it is one of the 18 catalog fields, else null. */
export function parseFieldBriefingKey(key: string | null | undefined): CareerField | null {
  if (typeof key !== "string" || !key.startsWith(FIELD_BRIEFING_PREFIX)) return null;
  const fieldId = key.slice(FIELD_BRIEFING_PREFIX.length);
  return (CAREER_FIELDS.find((field) => field.id === fieldId)?.id ?? null) as CareerField | null;
}

/**
 * The catalog field each learning path sits in. A path briefing uses the
 * path's own MDD terms plus this field's catalog phrases, so learners without
 * a Career Map get the same phrase filter.
 */
export const PATH_HOME_FIELD: Record<string, CareerField> = {
  "product-management": "product",
  "marketing-seo": "marketing",
  "branding-design": "creative",
  "quality-assurance": "it-data",
  "sales-revops": "sales",
  "customer-support": "customer",
  operations: "operations",
  "human-resources": "hr",
  "software-engineering": "engineering",
};

/**
 * Field phrases come from the catalog: every family's `newsTerms` (multi-word
 * phrases) plus the family's display headline (a posted job title).
 */
export function fieldPhrases(fieldId: CareerField): string[] {
  const families = CAREER_ROLE_FAMILIES.filter((family) => family.field === fieldId);
  return uniquePhrases([
    ...families.flatMap((family) => family.newsTerms),
    ...families.map((family) => displayHeadline(family) ?? family.headline),
  ]);
}

function splitTerms(terms: string): string[] {
  return terms
    .split(",")
    .map((entry) => entry.trim())
    // Multi-word only: a single word ("RPA", "Midjourney") is too loose a signal on its own.
    .filter((entry) => entry.split(/\s+/).length >= 2);
}

function buildCategories(): CareerPathCategory[] {
  return CAREER_PATHS.map((path) => {
    const sources = MDD_CAREER_MAPPINGS.filter((entry) => entry.mastPathId === path.id);
    const terms = [
      ...sources.map((entry) => entry.mddSearchTerms),
      MAST_PATH_EXTRA_TERMS[path.id] ?? "",
      // The path's own skill domain vocabulary keeps ranking anchored to MAST.
      path.coreSkillDomain,
    ]
      .map((entry) => entry.trim())
      .filter(Boolean)
      .join(", ");
    const homeField = PATH_HOME_FIELD[path.id];
    const phrases = uniquePhrases([...splitTerms(terms), ...(homeField ? fieldPhrases(homeField) : [])]);

    return {
      id: path.id,
      name: path.name,
      kind: "path" as const,
      ...(homeField ? { fieldId: homeField } : {}),
      phrases,
      searchTerms: terms,
      mddSources: sources.map((entry) => entry.mddId),
    };
  });
}

export const CAREER_PATH_CATEGORIES: CareerPathCategory[] = buildCategories();

export const CAREER_PATH_CATEGORY_MAP: Record<string, CareerPathCategory> = Object.fromEntries(
  CAREER_PATH_CATEGORIES.map((category) => [category.id, category]),
);

/** Learning-path categories only (unknown ids, field keys and "general" return null). */
export function getCareerPathCategory(pathId: string): CareerPathCategory | null {
  return CAREER_PATH_CATEGORY_MAP[pathId] ?? null;
}

/** The 18 field categories, in CAREER_FIELDS order, keyed "field:<id>". */
export const FIELD_CATEGORIES: BriefingCategory[] = CAREER_FIELDS.map(({ id, label }) => {
  const phrases = fieldPhrases(id);
  return {
    id: fieldBriefingKey(id),
    name: label,
    kind: "field" as const,
    fieldId: id,
    phrases,
    searchTerms: phrases.join(", "),
    mddSources: [],
  };
});

const FIELD_CATEGORY_MAP: Record<string, BriefingCategory> = Object.fromEntries(
  FIELD_CATEGORIES.map((category) => [category.id, category]),
);

/**
 * The "AI and work" briefing for learners with neither a Career Map nor a
 * learning path. Multi-word phrases and product names only.
 */
export const GENERAL_PHRASES: readonly string[] = [
  "generative AI",
  "artificial intelligence",
  "AI agents",
  "AI tools",
  "AI adoption",
  "AI at work",
  "AI in the workplace",
  "future of work",
  "AI jobs",
  "AI skills",
  "AI training",
  "AI regulation",
  "AI policy",
  "AI hiring",
  "AI automation",
  "large language model",
  "language models",
  "AI model",
  "AI chatbot",
  "ChatGPT",
  "OpenAI",
  "Anthropic",
  "Claude",
  "Gemini",
  "Copilot",
  "labor market",
  "job cuts",
  "upskilling",
  "reskilling",
];

export const GENERAL_CATEGORY: BriefingCategory = {
  id: GENERAL_BRIEFING_ID,
  name: "AI and work",
  kind: "general",
  phrases: [...GENERAL_PHRASES],
  searchTerms: GENERAL_PHRASES.join(", "),
  mddSources: [],
};

/** Any briefing key: a learning-path id, "field:<id>" or "general". Unknown keys return null. */
export function getBriefingCategory(key: string): BriefingCategory | null {
  if (key === GENERAL_BRIEFING_ID) return GENERAL_CATEGORY;
  return FIELD_CATEGORY_MAP[key] ?? CAREER_PATH_CATEGORY_MAP[key] ?? null;
}
