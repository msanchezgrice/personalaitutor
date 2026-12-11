/**
 * One landing page per Model Lab ad (Meta feed + story set, 2026-12-08).
 *
 * Each page repeats its ad's promise in the hero, so the click lands on the
 * same words it came from. Served at `/lp/{slug}`, noindexed and kept out of
 * the sitemap (paid traffic only). Every page logs `landing_page_viewed` and
 * `landing_cta_clicked` with `landing_variant = ad_{id}`, and every event
 * carries the visit's UTM tags and landing path, so the funnel can be split
 * by page (admin analytics: landing path breakdown) or by ad (utm_content).
 *
 * Honesty rules (AGENTS.md): Model Lab trains a LoRA adapter on River; it does
 * not publish the model to the proof site, so no ad page says it does (a
 * results card of stored side-by-sides is shown only if the learner opts in).
 * The separate in-context voice model *is* shown publicly as "Try my model";
 * keep the two apart in copy. The base-vs-tuned
 * example is an illustration and is labelled as one. No job outcomes or
 * timelines are promised.
 */

import { CAREER_MAP_TYPICAL_TIME_SENTENCE, HEADLINE_MIN_POSTINGS, POSTED_AS_MIN_POSTINGS, formatIsoDate, getTitleCount } from "@aitutor/shared";

/**
 * Which page body an ad gets. "model_lab" (default) is the 2026-12-08 Model
 * Lab page; "career_map" leads to the free map; "offer" sells the $99 pass.
 */
export type AdLandingTemplate = "model_lab" | "career_map" | "offer";

/**
 * "map": free Career Map (from=lp, never the Model Lab intent); "trial":
 * sign-up then Model Lab; "offer": sign-up then the billing gate, which starts
 * checkout for the $99 pass on its own; "connector": the MCP connector docs.
 */
export type AdLandingCta = "map" | "trial" | "offer" | "connector";

/** CAREER_MAP_STARTER_CHIPS ids a map CTA may pre-apply. */
export type AdLandingMapChip = "ops-logistics" | "project-program" | "sales-cs" | "marketing-comms";

/**
 * The proof element under a career_map / offer hero. Titles must be keys of
 * the counts snapshot; counts are read with getTitleCount() at render.
 */
export type AdLandingProof =
  | { kind: "route"; from: string; to: string; note: string }
  | { kind: "count"; title: string; rolePath: string }
  | { kind: "privacy" }
  | { kind: "offer" }
  | { kind: "voice" }
  | { kind: "chat"; question: string; title: string };

export type AdLanding = {
  /** Short id used in landing_variant (`ad_{id}`) and utm_content. */
  id: string;
  slug: string;
  /** Which ad this page answers, for the handoff doc and the Meta setup. */
  adName: string;
  adFormat: "feed" | "story";
  /** Meta ad copy (primary text, headline, description, CTA button). */
  ad: {
    primaryText: string;
    headline: string;
    description?: string;
    metaCta: "LEARN_MORE" | "SIGN_UP";
  };
  metaTitle: string;
  metaDescription: string;
  chip: string;
  h1: string;
  lede: string;
  /**
   * "map" starts on the free Career Map; "trial" goes to sign-up, then Model Lab.
   * Since the Dec 9 QA every ad page leads with the trial (the map stays as the
   * free second button): map-first pages lost the Model Lab promise on the map.
   */
  primaryCta: AdLandingCta;
  showExample: boolean;
  /** Optional role focus: changes the "what you build" cards order and copy. */
  role?: "marketing";
  /** Page body; default "model_lab". */
  template?: AdLandingTemplate;
  /** Shown under the h1 on career_map / offer pages. May hold {count} and {date} (the proof title's). */
  subhead?: string;
  /** 3-4 lines under the hero. */
  bullets?: readonly string[];
  proof?: AdLandingProof;
  /**
   * Starter chip named on the /map link (`chip=`, analytics only since
   * 2026-12-11: /map no longer pre-fills it for from=lp visitors).
   */
  mapChip?: AdLandingMapChip;
  /** Paste-box placeholder on /map for visitors from this page; see adLandingMapPlaceholder. */
  mapPlaceholder?: string;
  /** Overrides the template's default CTA label. */
  ctaLabel?: string;
  /** Image formats of the ad (both for the 2026-12b set). */
  formats?: readonly ("feed" | "story")[];
  /** Not to be uploaded yet, and why (the Meta sheet repeats it). */
  hold?: string;
};

const CAREER_MAP_BULLETS = [
  "The résumé lines behind every match, quoted",
  "About how many US postings used each title in the last 30 days, with the date",
  "Searches you can open in one click",
] as const;

const CAREER_MAP_SUBHEAD = `Paste your résumé. You get 4 job titles employers post for what you actually did, with dated US posting counts and ready-made LinkedIn, Indeed and Google searches. ${CAREER_MAP_TYPICAL_TIME_SENTENCE}`;

const BOTH_FORMATS = ["feed", "story"] as const;

/** The 2026-12b career-map ad set (brief sections A and B.2). Campaign `career_map_2026_12`. */
const CAREER_MAP_2026_12_LANDINGS: readonly AdLanding[] = [
  {
    id: "map-route-store-ops",
    slug: "map-store-ops",
    adName: "A1: ran the store (route card)",
    adFormat: "feed",
    formats: BOTH_FORMATS,
    ad: {
      primaryText: "Ran a store? See the job titles your experience fits, as employers post them, with dated US posting counts. Free.",
      headline: "See the titles employers post",
      description: "Free Career Map. No account.",
      metaCta: "LEARN_MORE",
    },
    metaTitle: "Ran a store? See the job titles employers post for that work",
    metaDescription:
      "Paste your résumé for a free Career Map: 4 job titles employers post for your work, with dated US posting counts and job searches.",
    template: "career_map",
    primaryCta: "map",
    mapChip: "ops-logistics",
    mapPlaceholder: "Paste your résumé, or describe your store work in a line or two.",
    chip: "Free Career Map · no account",
    h1: "Ran the store? See what employers call that work.",
    lede: "",
    subhead: CAREER_MAP_SUBHEAD,
    bullets: CAREER_MAP_BULLETS,
    proof: {
      kind: "route",
      from: "Store Manager",
      to: "Operations Manager",
      note: "Example route. Operations Manager lists Store Manager as a common background in our job-title catalog.",
    },
    ctaLabel: "Map my career, free",
    showExample: false,
  },
  {
    id: "map-route-csr-csm",
    slug: "map-customer-success",
    adName: "A2: years on the phones (route card)",
    adFormat: "feed",
    formats: BOTH_FORMATS,
    ad: {
      primaryText:
        "Years on the phones with customers? See the job titles employers post for that work, with dated US posting counts. Free.",
      headline: "Your work has a posted title",
      description: "Free. No account needed.",
      metaCta: "LEARN_MORE",
    },
    metaTitle: "Years on the phones? See the job titles employers post for that work",
    metaDescription:
      "Paste your résumé for a free Career Map: 4 job titles employers post for your work, with dated US posting counts and job searches.",
    template: "career_map",
    primaryCta: "map",
    mapChip: "sales-cs",
    mapPlaceholder: "Paste your résumé, or describe your work with customers in a line or two.",
    chip: "Free Career Map · no account",
    h1: "Years on the phones? Your work has a posted title.",
    lede: "",
    subhead: CAREER_MAP_SUBHEAD,
    bullets: CAREER_MAP_BULLETS,
    proof: {
      kind: "route",
      from: "Customer Service Representative",
      to: "Customer Success Manager",
      note: "Example route from our job-title catalog.",
    },
    ctaLabel: "Map my career, free",
    showExample: false,
  },
  {
    id: "count-ops-manager",
    slug: "count-operations-manager",
    adName: "A3: one title, its real count",
    adFormat: "feed",
    formats: BOTH_FORMATS,
    ad: {
      primaryText:
        "Operations Manager: about {count} US postings in the last 30 days ({shortDate}). Does your résumé fit it? Find out free.",
      headline: "Is this your next job title?",
      description: "Free Career Map",
      metaCta: "LEARN_MORE",
    },
    metaTitle: "Operations Manager: US postings in the last 30 days, and does your résumé fit?",
    metaDescription:
      "A dated count of US postings titled Operations Manager, and a free Career Map that checks whether your résumé fits it and which titles sit next to it.",
    template: "career_map",
    primaryCta: "map",
    mapChip: "ops-logistics",
    mapPlaceholder: "Paste your résumé, or describe the operations work you ran in a line or two.",
    chip: "Real job title · real count",
    h1: "Operations Manager: about {count} US postings in the last 30 days.",
    lede: "",
    subhead: `Checked {date}. Paste your résumé to see whether it fits your work, and which three titles sit next to it. ${CAREER_MAP_TYPICAL_TIME_SENTENCE}`,
    bullets: CAREER_MAP_BULLETS,
    proof: { kind: "count", title: "Operations Manager", rolePath: "/roles/operations-manager" },
    ctaLabel: "Check my résumé, free",
    showExample: false,
  },
  {
    id: "privacy-title-stays-yours",
    slug: "title-stays-yours",
    adName: "A4: your title is public, the backstory stays yours",
    adFormat: "feed",
    formats: BOTH_FORMATS,
    ad: {
      primaryText:
        "Your public page shows your new title. How you got there stays private. Map your résumé free, then build the proof.",
      headline: "Show the title. Keep the backstory.",
      description: "Free Career Map to start",
      metaCta: "LEARN_MORE",
    },
    metaTitle: "Your public page shows your new title. How you got there stays yours.",
    metaDescription:
      "Your Career Map and your old titles stay on a private link. Your public site shows the title you are going for and the proof you built.",
    template: "career_map",
    primaryCta: "map",
    chip: "Your Career Map is private",
    h1: "Your public page shows your new title. How you got there stays yours.",
    lede: "",
    subhead:
      "Your Career Map, the lines it quotes and your old titles stay on a private link. Your public site shows the title you are going for and the proof you built.",
    bullets: [
      "Map: private until you share the link, and you can delete it any time",
      "Public site: your new title, your projects, your verified badges",
      "Never on your public site: your previous job title or how your map translated it",
    ],
    proof: { kind: "privacy" },
    ctaLabel: "Map my career, free",
    showExample: false,
  },
  {
    id: "offer-career-switch-99",
    slug: "career-switch-99",
    adName: "A5: the $99 pass",
    adFormat: "feed",
    formats: BOTH_FORMATS,
    ad: {
      primaryText:
        "$99 once for 90 days: your own site, a live proof tool, checkable skill badges and an AI tutor. No subscription.",
      headline: "90-Day Career Switch: $99 once",
      description: "7-day money-back guarantee",
      metaCta: "SIGN_UP",
    },
    metaTitle: "90-Day Career Switch: $99 once, 90 days to build proof",
    metaDescription:
      "Your own site, a live proof tool, verified skill badges and an AI tutor that knows your map. $99 one-time for 90 days, no subscription, 7-day money-back guarantee.",
    template: "offer",
    primaryCta: "offer",
    chip: "90-Day Career Switch · $99 once",
    h1: "$99 once. 90 days to build proof a hiring manager can open.",
    lede: "",
    subhead: "No subscription. 7-day money-back guarantee. Your earned badges and a read-only site stay live after the 90 days.",
    bullets: [
      "Your own public portfolio site (yourname.myaiskilltutor.app) with a live, interactive proof tool",
      "Verified skill badges anyone can check — add them to LinkedIn",
      "Guided skill modules + an AI coach that knows your Career Map",
      "Model Lab: train a small AI model on your own writing and test it against the base",
      "Your earned badges and a read-only portfolio site stay live after the 90 days",
    ],
    proof: { kind: "offer" },
    showExample: false,
  },
  {
    id: "voice-model-try-my-model",
    slug: "voice-model",
    adName: "A6: a model that writes like you (voice model)",
    adFormat: "feed",
    formats: BOTH_FORMATS,
    ad: {
      primaryText:
        "Give a model 5 to 40 samples of your writing. It learns your voice, and visitors to your page can compare it with the base.",
      headline: "A model that writes like you",
      description: "In the $99 pass",
      metaCta: "LEARN_MORE",
    },
    metaTitle: "A model that writes like you, on your own public page",
    metaDescription:
      "Paste 5 to 40 samples of your writing. Your voice model learns how you write, and visitors to your page can compare it with the untuned base model.",
    template: "offer",
    primaryCta: "offer",
    chip: "Voice model · part of the 90-Day Career Switch",
    h1: "A model that writes like you, on your own public page.",
    lede: "",
    subhead:
      "Paste 5 to 40 samples of your writing. Your voice model learns how you write, and visitors to your page can give it a task and compare it with the untuned base model.",
    bullets: [
      "Tuned in context on your own samples; its model card says exactly how",
      "\"Try my model\" on your public page, next to the base model",
      "You choose whether to publish it",
      "Want a real fine-tune too? Model Lab trains a LoRA adapter on an open model (kept in your account)",
    ],
    proof: { kind: "voice" },
    showExample: false,
  },
  {
    id: "ask-your-ai-connector",
    slug: "ask-your-ai",
    adName: "A8: ask your AI (connector)",
    adFormat: "feed",
    formats: BOTH_FORMATS,
    hold: "Hold until a directory listing is approved (Anthropic or OpenAI); then name only the approved directory.",
    ad: {
      primaryText:
        "Ask Claude or ChatGPT what your job is called now. Our free connector answers with titles employers post and dated counts.",
      headline: "Ask your AI what your job is called",
      description: "Free, read-only connector",
      metaCta: "LEARN_MORE",
    },
    metaTitle: "Ask your AI what your job is called now",
    metaDescription:
      "A free, read-only connector that answers with the job titles employers post for your work and dated US posting counts.",
    template: "career_map",
    primaryCta: "connector",
    chip: "Free connector · read-only",
    h1: "Ask your AI what your job is called now.",
    lede: "",
    subhead:
      "Add our free, read-only connector to your AI assistant and ask what your work is called in job postings today. It answers from our job-title catalog, with dated US posting counts and job searches.",
    bullets: [
      "Read-only: no account, no key, and it never stores what you ask",
      "Titles employers post, each with its dated US posting count",
      "LinkedIn, Indeed and Google searches for each title",
    ],
    proof: {
      kind: "chat",
      question: "I ran a dental office for 9 years. What is that job called in postings now?",
      title: "Practice Manager",
    },
    ctaLabel: "Add the connector",
    showExample: false,
  },
];

export const AD_LANDINGS: readonly AdLanding[] = [
  {
    id: "interview",
    slug: "fine-tune-interview",
    adName: "Ad 1: the interview question (feed)",
    adFormat: "feed",
    ad: {
      primaryText:
        "\"Have you ever fine-tuned a model?\" Next time, say yes. Train a small AI model on your own past work and keep the before-and-after test to show. No code.",
      headline: "Train your first AI model",
      description: "In the $99 pass",
      metaCta: "LEARN_MORE",
    },
    metaTitle: "Have you ever fine-tuned a model? Train one on your own work",
    metaDescription:
      "Train a small open AI model on your own past work, test it against the untuned base, and walk an interviewer through what you did. No code.",
    chip: "For the interview question you keep getting",
    h1: "\"Have you ever fine-tuned a model?\" Next time, say yes.",
    lede:
      "Train a small open model on your own past work, test it against the untuned base, and keep the results to walk an interviewer through. Not sure where to start? A free Career Map shows the job titles employers post for your work, the gaps to close first and a proof plan.",
    primaryCta: "trial",
    showExample: false,
  },
  {
    id: "base_vs_yours",
    slug: "base-vs-your-model",
    adName: "Ad 2: base vs. your model (feed)",
    adFormat: "feed",
    ad: {
      primaryText:
        "Same prompt, two models. One learned from your old emails. Fine-tune one on your work and run the side-by-side in interviews.",
      headline: "Proof beats \"familiar with AI\"",
      description: "Real fine-tuning. No code.",
      metaCta: "SIGN_UP",
    },
    metaTitle: "Same prompt, two models: train one on your own work",
    metaDescription:
      "Fine-tune an open model on your own emails, briefs or specs, then compare it side by side with the untuned base. Real LoRA fine-tuning, no code.",
    chip: "Real fine-tuning · no code",
    h1: "Same prompt. One model learned from your work.",
    lede:
      "Fine-tune an open model on your old emails, briefs or specs, then run the same prompt through it and the untuned base. Run the side-by-side in your interview; it is your choice whether to show the results on your public page.",
    primaryCta: "trial",
    showExample: true,
  },
  {
    id: "marketers",
    slug: "marketers-train-a-model",
    adName: "Ad 3: marketers (feed)",
    adFormat: "feed",
    ad: {
      primaryText:
        "Marketers: your old campaign briefs can train an AI model. Turn them into a brief writer that sounds like you, plus a résumé line you can explain in any interview.",
      headline: "Your briefs, your model",
      description: "Free career map to start",
      metaCta: "LEARN_MORE",
    },
    metaTitle: "Marketers: train an AI model on your own campaign briefs",
    metaDescription:
      "Turn your past campaign briefs and launch emails into a brief writer that sounds like you, and a résumé line you can explain. Start with a free Career Map.",
    chip: "For marketers",
    h1: "Your old campaign briefs can train an AI model.",
    lede:
      "Turn them into a brief writer that sounds like you, and a résumé line you can explain in any interview. Want a second opinion first? A free Career Map reads your résumé and names the marketing titles employers post for your work, with US posting counts.",
    primaryCta: "trial",
    showExample: true,
    role: "marketing",
  },
  {
    id: "not_obsolete",
    slug: "experience-not-obsolete",
    adName: "Ad 4: unmapped, not obsolete (story)",
    adFormat: "story",
    ad: {
      primaryText:
        "Your experience isn't obsolete. Train it into a model. Fine-tune a small open model on your past work and keep the test results to show. No code.",
      headline: "Train my first model",
      metaCta: "LEARN_MORE",
    },
    metaTitle: "Your experience isn't obsolete. Train it into a model.",
    metaDescription:
      "See the job titles employers post for your experience, free, then fine-tune a small open model on your own past work. No code.",
    chip: "Unmapped, not obsolete",
    h1: "Your experience isn't obsolete. Train it into a model.",
    lede:
      "Fine-tune a small open model on your own past work. No code. Not sure where to start? A free Career Map shows the job titles employers post for your work, the gaps to close first and a proof plan.",
    primaryCta: "trial",
    showExample: false,
  },
  {
    id: "three_steps",
    slug: "fine-tune-three-steps",
    adName: "Ad 5: three steps (story)",
    adFormat: "story",
    ad: {
      primaryText:
        "Upload samples of your work. Train an open model on them. Compare it with the base model. That's a fine-tuning project you can talk about in interviews.",
      headline: "Fine-tune a model. No code.",
      metaCta: "SIGN_UP",
    },
    metaTitle: "Fine-tune your first AI model in three steps. No code.",
    metaDescription:
      "Upload samples of your own work, train an open model on them, and compare it with the base model. Included in 90-Day Career Switch ($99 one-time).",
    chip: "Included in 90-Day Career Switch · $99 one-time",
    h1: "Fine-tune your first AI model. No code.",
    lede:
      "Three steps: paste in samples of your past work, train an open model on them, and compare it with the untuned base. Our guided studio walks you through each one in plain language.",
    primaryCta: "trial",
    showExample: false,
  },
  ...CAREER_MAP_2026_12_LANDINGS,
] as const;

export function getAdLanding(slug: string): AdLanding | null {
  return AD_LANDINGS.find((landing) => landing.slug === slug) ?? null;
}

export function getAdLandingById(id: string | null | undefined): AdLanding | null {
  if (typeof id !== "string" || !id) return null;
  return AD_LANDINGS.find((landing) => landing.id === id) ?? null;
}

const DEFAULT_MAP_PLACEHOLDER = "Paste your résumé, or describe your last job in a line or two.";

/**
 * The /map paste-box placeholder for a visitor from this ad page: the page's
 * own line, else one built from its example route's starting title, else a
 * plain default. Never sample text in the box itself (see CareerMapInput).
 */
export function adLandingMapPlaceholder(landing: Pick<AdLanding, "mapPlaceholder" | "proof"> | null): string {
  if (!landing) return DEFAULT_MAP_PLACEHOLDER;
  if (landing.mapPlaceholder) return landing.mapPlaceholder;
  if (landing.proof?.kind === "route") return `Paste your résumé, or describe your work as a ${landing.proof.from} in a line or two.`;
  return DEFAULT_MAP_PLACEHOLDER;
}

export function adLandingVariant(landing: Pick<AdLanding, "id">): string {
  return `ad_${landing.id}`;
}

/** Map entry that remembers which ad page sent the visitor. */
export function adLandingMapHref(landing: Pick<AdLanding, "id">): string {
  return `/map?from=model_lab&lp=${encodeURIComponent(landing.id)}`;
}

/** Trial entry: sign up, then the billing gate, then Model Lab. */
export { MODEL_LAB_TRIAL_HREF as AD_LANDING_TRIAL_HREF, MODEL_LAB_SIGNED_IN_HREF as AD_LANDING_SIGNED_IN_HREF } from "@/lib/model-lab/intent";

/**
 * The URL an ad should point at: the page plus UTM tags that identify the
 * campaign and the ad, so every funnel row can be traced to it.
 */
export function adLandingDestinationUrl(
  siteUrl: string,
  landing: Pick<AdLanding, "id" | "slug">,
  campaign = "model_lab_launch",
): string {
  const params = new URLSearchParams({
    utm_source: "facebook",
    utm_medium: "paid_social",
    utm_campaign: campaign,
    utm_content: landing.id,
  });
  return `${siteUrl.replace(/\/$/, "")}/lp/${landing.slug}?${params.toString()}`;
}

/** Query keys a landing page passes on to its CTA, so the next step keeps the ad's attribution. */
export const AD_CARRY_QUERY_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "utm_id",
  "ad_id",
  "fbclid",
  "gclid",
  "msclkid",
  "twclid",
  "li_fat_id",
  "pb_traffic_type",
] as const;

/** Appends the visit's attribution keys (and only those) to an internal href. */
export function withCarriedQuery(href: string, query: Record<string, string | string[] | undefined> | URLSearchParams): string {
  const read = (key: string) => {
    const value = query instanceof URLSearchParams ? query.get(key) : query[key];
    const first = Array.isArray(value) ? value[0] : value;
    return typeof first === "string" ? first.trim().slice(0, 300) : "";
  };
  const [path, hash = ""] = href.split("#");
  const url = new URL(path, "https://carry.invalid");
  let added = false;
  for (const key of AD_CARRY_QUERY_KEYS) {
    const value = read(key);
    if (!value || url.searchParams.has(key)) continue;
    url.searchParams.set(key, value);
    added = true;
  }
  if (!added) return href;
  return `${url.pathname}${url.search}${hash ? `#${hash}` : ""}`;
}

/**
 * Map entry for career_map pages: `from=lp` (not `from=model_lab`, which would
 * set the 30-day Model Lab intent and switch the map result's buttons).
 */
export function adLandingCareerMapHref(landing: Pick<AdLanding, "id" | "mapChip">): string {
  const chip = landing.mapChip ? `&chip=${encodeURIComponent(landing.mapChip)}` : "";
  return `/map?from=lp&lp=${encodeURIComponent(landing.id)}${chip}`;
}

/**
 * Offer entry: sign up, then the dashboard with billing_resume=1, which starts
 * Stripe checkout for the default plan (career_switch_90d) with no extra click.
 */
export const AD_LANDING_OFFER_HREF =
  "/sign-up?redirect_url=%2Fdashboard%3Freturn_to%3D%252Fdashboard%252Fproof%26billing_resume%3D1&from=pricing";
export const AD_LANDING_OFFER_SIGNED_IN_HREF = "/dashboard?return_to=%2Fdashboard%2Fproof&billing_resume=1";
export const AD_LANDING_CONNECTOR_HREF = "/mcp";

export type AdLandingCountedTitle = { title: string; min: number };

/** Every title a page prints with a count, and the floor it must clear (10 shown, 25 as a headline). */
export function adLandingCountedTitles(landing: Pick<AdLanding, "proof">): AdLandingCountedTitle[] {
  const proof = landing.proof;
  if (!proof) return [];
  if (proof.kind === "route") {
    return [
      { title: proof.from, min: POSTED_AS_MIN_POSTINGS },
      { title: proof.to, min: POSTED_AS_MIN_POSTINGS },
    ];
  }
  if (proof.kind === "count") return [{ title: proof.title, min: HEADLINE_MIN_POSTINGS }];
  if (proof.kind === "chat") return [{ title: proof.title, min: POSTED_AS_MIN_POSTINGS }];
  return [];
}

/** False when a counted title is missing from the counts or under its floor: the page must not render. */
export function adLandingCountsOk(landing: Pick<AdLanding, "proof">): boolean {
  return adLandingCountedTitles(landing).every(({ title, min }) => (getTitleCount(title)?.count ?? -1) >= min);
}

/** The title whose count fills {count} / {date} in a page's copy. */
function countTitle(landing: Pick<AdLanding, "proof">): string | null {
  const proof = landing.proof;
  if (!proof) return null;
  if (proof.kind === "route") return proof.to;
  if (proof.kind === "count" || proof.kind === "chat") return proof.title;
  return null;
}

/** Fills {count}, {date} and {shortDate} from the snapshot at call time. Throws when a token has no count. */
export function fillAdLandingCopy(text: string, landing: Pick<AdLanding, "proof" | "id">): string {
  if (!/\{(count|date|shortDate)\}/.test(text)) return text;
  const title = countTitle(landing);
  const entry = title ? getTitleCount(title) : null;
  if (!entry) throw new Error(`AD_LANDING_COUNT_MISSING:${landing.id}`);
  const date = formatIsoDate(entry.checkedAt);
  return text
    .replace(/\{count\}/g, entry.count.toLocaleString("en-US"))
    .replace(/\{date\}/g, date)
    .replace(/\{shortDate\}/g, date.replace(/, \d{4}$/, ""));
}
