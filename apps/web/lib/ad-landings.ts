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

export type AdLandingCta = "map" | "trial";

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
};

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
] as const;

export function getAdLanding(slug: string): AdLanding | null {
  return AD_LANDINGS.find((landing) => landing.slug === slug) ?? null;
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
