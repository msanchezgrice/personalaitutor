import type { CareerMapLineId } from "../career-map";

/**
 * Role-family catalog types (build spec §1, 2026-12-10).
 *
 * A role family is one job as employers post it: a headline title with at
 * least 25 US postings in the last 30 days, plus the other strings the same
 * job is posted under. Posting counts never live in this data; they come from
 * counts-snapshot.json (and later the count job) through getTitleCount().
 */

export const CAREER_FIELDS = [
  { id: "ai", label: "AI" },
  { id: "engineering", label: "Engineering" },
  { id: "product", label: "Product and projects" },
  { id: "marketing", label: "Marketing" },
  { id: "sales", label: "Sales" },
  { id: "customer", label: "Customer" },
  { id: "operations", label: "Operations and administration" },
  { id: "supply-chain", label: "Supply chain and logistics" },
  { id: "finance", label: "Finance and accounting" },
  { id: "hr", label: "HR and people" },
  { id: "legal", label: "Legal, risk and compliance" },
  { id: "healthcare", label: "Healthcare" },
  { id: "education", label: "Education and training" },
  { id: "public-sector", label: "Public sector" },
  { id: "it-data", label: "IT and data" },
  { id: "creative", label: "Creative and design" },
  { id: "trades", label: "Trades, field and industrial" },
  { id: "retail", label: "Retail and hospitality" },
] as const;

export type CareerField = (typeof CAREER_FIELDS)[number]["id"];

/**
 * Learning-path ids (packages/shared/src/matrix.ts CAREER_PATHS). The old
 * catalogs typed this as a plain string; no union was exported, so it is
 * declared here and a unit test keeps it equal to CAREER_PATHS.
 */
export const CAREER_PATH_IDS = [
  "product-management",
  "marketing-seo",
  "branding-design",
  "quality-assurance",
  "sales-revops",
  "customer-support",
  "operations",
  "human-resources",
  "software-engineering",
] as const;

export type CareerPathId = (typeof CAREER_PATH_IDS)[number];

export type CareerFamilyKind = "new" | "reshaped" | "growth";
export type CareerFamilyReach = "open" | "stretch" | "advanced";
export type CareerFamilyContentStatus = "draft" | "ready";

export type TaskVocabularyEntry = {
  /** How the task was written on an older (2015–2021) résumé ("Pulled weekly sales reports in Excel"). */
  then: string;
  /** What postings call the task now ("pipeline reporting and forecasting"). */
  postedAs: string;
  /** 1–4 specific products or skills postings name ("Salesforce reports", "Power BI"). */
  expectedTools: string[];
  /** One sentence: what software now does, what the person still does. */
  whatChanged: string;
};

export type CareerRoleFamily = {
  /** kebab-case, stable forever. */
  id: string;
  field: CareerField;
  /** The posted title we lead with. */
  headline: string;
  /** Other posted strings for the same job. Strings under 10 postings are filtered at read time. */
  alsoPostedAs: string[];
  /**
   * new      = a title that barely existed five years ago
   * reshaped = a long-standing title whose tasks have changed
   * growth   = a long-standing title with measured hiring growth
   */
  kind: CareerFamilyKind;
  reach: CareerFamilyReach;
  /** For specialised titles: the job you usually need first. */
  baseFamilyId?: string;
  /** One plain sentence; required for stretch and advanced families that are "ready". */
  barrier?: string;
  /** "draft" until the content fields below are authored; "ready" once they pass the completeness test. */
  contentStatus: CareerFamilyContentStatus;
  /** One sentence: what the job is, as postings describe it. */
  blurb: string;
  line: CareerMapLineId;
  /** Feeds the course-switch suggestion. */
  careerPathId: CareerPathId;
  /** Scorer keywords and phrases (lowercase): what a fitting résumé contains. */
  signals: string[];
  /** Titles people commonly come from (4–8). */
  sourceBackgrounds: string[];
  /** 3–6. */
  coreCapabilities: string[];
  /** 3–4 concrete things to learn first. */
  typicalGaps: string[];
  /** 5–8 entries (build spec §4). */
  taskVocabulary: TaskVocabularyEntry[];
  /** 4–8 multi-word phrases for the news filter. */
  newsTerms: string[];
  blsSocCode?: string;
  blsOccupationTitle?: string;
  honestObstacleNote?: string;
  /** Retired catalog ids that now resolve here. */
  legacyIds: string[];
};
