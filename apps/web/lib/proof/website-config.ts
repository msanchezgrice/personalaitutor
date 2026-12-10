/**
 * Proof Website Builder: the presentation layer a learner customizes on top of
 * their proof site (/u/{handle}, {handle}.myaiskilltutor.app).
 *
 * Pure module (no server-only, no React) so the builder UI, the API route,
 * the store and the public page all share one normalizer. Everything that is
 * read back from storage or posted by a client goes through
 * `normalizeProofWebsiteConfig`, which bounds every field and drops anything
 * unknown. All copy is rendered as React text (never HTML), so the limits here
 * are about layout sanity, not escaping.
 */

import {
  DEFAULT_SITE_ACCENT,
  DEFAULT_SITE_STYLE,
  isSiteAccent,
  isSiteStyle,
  siteStyleFromLegacyTheme,
  type SiteAccent,
  type SiteStyle,
} from "@/lib/proof/site-style";
import { normalizeSiteImage, siteImageUrlPrefixFromEnv, type SiteImage } from "@/lib/proof/site-image";

export type { SiteImage } from "@/lib/proof/site-image";

/** Older theme field, kept so saved designs still parse. The page look now comes from `style` and `accent`. */
export type ProofWebsiteTheme = "warm-editorial" | "studio-dark" | "executive-clean";

export type ProofWebsiteThemeMeta = {
  id: ProofWebsiteTheme;
  label: string;
  description: string;
  /** Swatches for the theme picker: ground, surface, ink, accent. */
  swatches: [string, string, string, string];
};

export const PROOF_WEBSITE_THEMES: ReadonlyArray<ProofWebsiteThemeMeta> = [
  {
    id: "warm-editorial",
    label: "Warm Editorial",
    description: "Cream paper, serif headlines and terracotta accents. Reads like a magazine profile.",
    swatches: ["#faf6ee", "#fffdf8", "#231c14", "#a3461f"],
  },
  {
    id: "studio-dark",
    label: "Studio Dark",
    description: "Low-light studio canvas with mint accents. Makes live tools and demos pop.",
    swatches: ["#0d1210", "#151c19", "#eef4f1", "#34d399"],
  },
  {
    id: "executive-clean",
    label: "Executive Clean",
    description: "Crisp white, navy accents and tight type. Built for hiring managers who skim.",
    swatches: ["#ffffff", "#f6f8fb", "#0b1324", "#1e3a8a"],
  },
];

export const PROOF_WEBSITE_THEME_IDS = PROOF_WEBSITE_THEMES.map((theme) => theme.id) as ProofWebsiteTheme[];

export function isProofWebsiteTheme(value: unknown): value is ProofWebsiteTheme {
  return value === "warm-editorial" || value === "studio-dark" || value === "executive-clean";
}

export type ProofWebsiteCaseStudy = {
  id: string;
  /** Short project name, e.g. "Night-shift ticket triage". */
  title: string;
  /** The situation / problem before. */
  context: string;
  /** What the learner did (with AI, with a human checkpoint). */
  approach: string;
  /** What came out of it. */
  outcome: string;
  /** Optional headline figure, e.g. "6 h/week back". Learner-entered, shown as written. */
  metric: string;
  /** Optional generated illustration (lib/proof/site-image.ts). Absent in older saves. */
  image?: SiteImage;
};

export type ProofWebsiteSections = {
  /** The live proof workbench tool (if one is saved). */
  tool: boolean;
  /** The published sandbox mini-app (if one is published). */
  sandbox: boolean;
  /** Verified skill badges strip (if any are earned). */
  badges: boolean;
  /** Kept for older saves only. The before -> now mapping is private and never shown on the public page. */
  translations: boolean;
};

export type ProofWebsiteConfig = {
  theme: ProofWebsiteTheme;
  /** The page style (lib/proof/site-style.ts). Missing in older saves: derived from `theme`, else Plain. */
  style: SiteStyle;
  /** Accent colour for links, the primary button and the Signal band. */
  accent: SiteAccent;
  /** Big positioning line above the bio. Empty = not shown. */
  heroHeadline: string;
  /** Target AI-era title override. Empty = the proof site / career map title. */
  targetTitle: string;
  /** Bio / story override. Empty = the proof site bio. */
  story: string;
  /** Optional generated cover image for the hero (lib/proof/site-image.ts). Absent in older saves. */
  coverImage?: SiteImage;
  caseStudies: ProofWebsiteCaseStudy[];
  sections: ProofWebsiteSections;
  updatedAt?: string;
};

export type ProofWebsiteNormalizeOptions = {
  /**
   * Where generated images may live (see siteImageUrlPrefixFromEnv). Defaults
   * to the server environment; the browser builder passes the server's value.
   * Null: no image URL is accepted.
   */
  imageUrlPrefix?: string | null;
};

function resolveImagePrefix(options: ProofWebsiteNormalizeOptions | undefined): string | null {
  return options && "imageUrlPrefix" in options ? (options.imageUrlPrefix ?? null) : siteImageUrlPrefixFromEnv();
}

export const PROOF_WEBSITE_LIMITS = {
  heroHeadline: 140,
  targetTitle: 80,
  story: 1200,
  caseStudies: 6,
  caseTitle: 90,
  caseContext: 360,
  caseApproach: 480,
  caseOutcome: 360,
  caseMetric: 40,
} as const;

export const DEFAULT_PROOF_WEBSITE_SECTIONS: ProofWebsiteSections = {
  tool: true,
  sandbox: true,
  badges: true,
  translations: true,
};

export const DEFAULT_PROOF_WEBSITE_THEME: ProofWebsiteTheme = "warm-editorial";

/** Collapses control characters and runs of spaces (keeps single newlines in long text). */
export function cleanWebsiteText(value: unknown, max: number, options: { multiline?: boolean } = {}): string {
  if (typeof value !== "string") return "";
  // eslint-disable-next-line no-control-regex
  let text = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "");
  if (options.multiline) {
    text = text
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((line) => line.replace(/[ \t]+/g, " ").trim())
      .join("\n")
      .replace(/\n{3,}/g, "\n\n");
  } else {
    text = text.replace(/\s+/g, " ");
  }
  return text.trim().slice(0, max).trim();
}

function caseId(value: unknown, index: number): string {
  if (typeof value === "string" && /^[a-z0-9-]{1,40}$/i.test(value)) return value;
  return `case-${index + 1}`;
}

export function normalizeCaseStudy(raw: unknown, index: number, options?: ProofWebsiteNormalizeOptions): ProofWebsiteCaseStudy | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const study: ProofWebsiteCaseStudy = {
    id: caseId(obj.id, index),
    title: cleanWebsiteText(obj.title, PROOF_WEBSITE_LIMITS.caseTitle),
    context: cleanWebsiteText(obj.context, PROOF_WEBSITE_LIMITS.caseContext, { multiline: true }),
    approach: cleanWebsiteText(obj.approach, PROOF_WEBSITE_LIMITS.caseApproach, { multiline: true }),
    outcome: cleanWebsiteText(obj.outcome, PROOF_WEBSITE_LIMITS.caseOutcome, { multiline: true }),
    metric: cleanWebsiteText(obj.metric, PROOF_WEBSITE_LIMITS.caseMetric),
  };
  // A case study needs a title and at least one body field to be worth showing.
  if (!study.title || !(study.context || study.approach || study.outcome)) return null;
  const image = obj.image === undefined ? null : normalizeSiteImage(obj.image, resolveImagePrefix(options));
  return image ? { ...study, image } : study;
}

function normalizeSections(raw: unknown): ProofWebsiteSections {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const pick = (key: keyof ProofWebsiteSections) => (typeof obj[key] === "boolean" ? (obj[key] as boolean) : DEFAULT_PROOF_WEBSITE_SECTIONS[key]);
  return { tool: pick("tool"), sandbox: pick("sandbox"), badges: pick("badges"), translations: pick("translations") };
}

/** Bounded, cleaned copy of an untrusted config. Never throws; unknown input gives the defaults. */
export function normalizeProofWebsiteConfig(raw: unknown, options?: ProofWebsiteNormalizeOptions): ProofWebsiteConfig {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const imageOptions: ProofWebsiteNormalizeOptions = { imageUrlPrefix: resolveImagePrefix(options) };
  const coverImage = obj.coverImage === undefined ? null : normalizeSiteImage(obj.coverImage, imageOptions.imageUrlPrefix ?? null);
  const seen = new Set<string>();
  const caseStudies: ProofWebsiteCaseStudy[] = [];
  if (Array.isArray(obj.caseStudies)) {
    for (const entry of obj.caseStudies) {
      if (caseStudies.length >= PROOF_WEBSITE_LIMITS.caseStudies) break;
      const study = normalizeCaseStudy(entry, caseStudies.length, imageOptions);
      if (!study) continue;
      let id = study.id;
      let n = 2;
      while (seen.has(id)) id = `${study.id}-${n++}`;
      seen.add(id);
      caseStudies.push({ ...study, id });
    }
  }
  const legacy = isSiteStyle(obj.style) ? null : siteStyleFromLegacyTheme(obj.theme);
  return {
    theme: isProofWebsiteTheme(obj.theme) ? obj.theme : DEFAULT_PROOF_WEBSITE_THEME,
    style: isSiteStyle(obj.style) ? obj.style : (legacy?.style ?? DEFAULT_SITE_STYLE),
    accent: isSiteAccent(obj.accent) ? obj.accent : (legacy && !isSiteStyle(obj.style) ? legacy.accent : DEFAULT_SITE_ACCENT),
    heroHeadline: cleanWebsiteText(obj.heroHeadline, PROOF_WEBSITE_LIMITS.heroHeadline),
    targetTitle: cleanWebsiteText(obj.targetTitle, PROOF_WEBSITE_LIMITS.targetTitle),
    story: cleanWebsiteText(obj.story, PROOF_WEBSITE_LIMITS.story, { multiline: true }),
    // Only present when set, so older designs normalize exactly as before.
    ...(coverImage ? { coverImage } : {}),
    caseStudies,
    sections: normalizeSections(obj.sections),
    ...(typeof obj.updatedAt === "string" && obj.updatedAt.length <= 40 ? { updatedAt: obj.updatedAt } : {}),
  };
}

export function defaultProofWebsiteConfig(): ProofWebsiteConfig {
  return normalizeProofWebsiteConfig({});
}

/** Case-study starters for the builder's "Add from a starter" menu. Plain, non-tech examples with no invented employers. */
export const CASE_STUDY_STARTERS: ReadonlyArray<Omit<ProofWebsiteCaseStudy, "id">> = [
  {
    title: "Weekly ops log triage",
    context: "Every Monday I sorted 40+ maintenance and support tickets by hand to decide what the crew tackled first.",
    approach: "Built an AI-assisted triage sheet that scores each ticket by cost and urgency, with me approving the top five before they go out.",
    outcome: "The Monday sort became a 15-minute review instead of a morning, and nothing high-cost slipped to the next week.",
    metric: "3 h/week back",
  },
  {
    title: "Policy exception audit",
    context: "Exception requests arrived by email with missing sign-offs, so audits found gaps months later.",
    approach: "Wrote a rubric-driven AI checker that flags missing evidence and drafts the follow-up, with a human sign-off step before anything is approved.",
    outcome: "Every exception now has a complete evidence trail before approval, and the follow-ups go out the same day.",
    metric: "",
  },
  {
    title: "Shift coverage planner",
    context: "Call-outs left gaps across six locations and rebalancing took a string of phone calls.",
    approach: "Prototyped a coverage planner that suggests swaps from the roster rules, then routes the final call to the shift lead.",
    outcome: "Coverage gaps get a proposed fix in minutes, and the lead still makes the final decision.",
    metric: "",
  },
];

/** The public demo page's website design (Jordan Ellis, fictional showcase persona). */
export const DEMO_PROOF_WEBSITE_CONFIG: ProofWebsiteConfig = normalizeProofWebsiteConfig({
  theme: "warm-editorial",
  style: "ledger",
  accent: "red",
  heroHeadline: "Seven years of running stores, rebuilt as AI workflows you can test on this page.",
  targetTitle: "AI Operations Specialist",
  story: "",
  sections: { tool: true, sandbox: true, badges: true, translations: true },
  caseStudies: [
    {
      id: "ops-triage",
      title: "Monday ops-log triage, rebuilt",
      context: "Forty-plus store and maintenance tickets landed in a spreadsheet every week, and the sort decided which crews moved first.",
      approach: "Built a weighted Pareto scorer for the raw log, then added a human review step so the regional lead approves the top items before dispatch.",
      outcome: "Sample run: the highest-cost issues surface in the first screen, with a one-click export for the crew brief. Try it in the workbench below.",
      metric: "Sample data",
    },
    {
      id: "policy-audit",
      title: "Policy exception audit guardrail",
      context: "Vendor sign-offs and policy exceptions were checked by hand across regional branches, months after the fact.",
      approach: "Designed a deterministic rubric that flags missing evidence before approval and drafts the follow-up note for a human to send.",
      outcome: "Every exception carries its evidence trail before approval. The rubric is live in the Policy Audit tool below.",
      metric: "Human sign-off",
    },
    {
      id: "intake-roi",
      title: "Intake automation business case",
      context: "Leadership wanted a straight answer on whether automating intake was worth the setup time.",
      approach: "Built an ROI calculator with conservative, expected and optimistic scenarios and the assumptions written out in plain language.",
      outcome: "A business case a hiring manager can stress-test themselves. It runs in the published sandbox app below.",
      metric: "Interactive",
    },
  ],
});
