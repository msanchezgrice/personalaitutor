import React from "react";
import { CampaignExample } from "@/components/ad-landing/campaign-example";
import campaign from "@/components/ad-landing/campaign.module.css";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HomePageTracking } from "@/components/home-page-tracking";
import { ModelLabIntentMarker } from "@/components/model-lab/model-lab-intent-marker";
import { ModelLabIntentClear } from "@/components/model-lab/model-lab-intent-clear";
import { AdLandingTemplateBody } from "@/components/ad-landing/ad-landing-template";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { LANDING_PRICING } from "@/components/landing/landing-content";
import {
  CAREER_MAP_OFFER_CTA,
  CAREER_MAP_OFFER_NAME,
  MODEL_LAB_SIGNED_IN_LABEL,
  PRICING_MONTHLY_SIGNED_IN_HREF,
  PRICING_MONTHLY_SIGNUP_HREF,
} from "@/lib/career-map/constants";
import {
  AD_LANDINGS,
  AD_LANDING_CONNECTOR_HREF,
  AD_LANDING_OFFER_HREF,
  AD_LANDING_OFFER_SIGNED_IN_HREF,
  AD_LANDING_SIGNED_IN_HREF,
  AD_LANDING_TRIAL_HREF,
  adLandingCareerMapHref,
  adLandingCountsOk,
  adLandingMapHref,
  adLandingVariant,
  getAdLanding,
  withCarriedQuery,
  type AdLanding,
} from "@/lib/ad-landings";
import { ensureLiveTitleCounts } from "@/lib/career-catalog/live-counts";
import { getAuthSeed } from "@/lib/auth";
import { BRAND_NAME, getSiteUrl } from "@/lib/site";

/**
 * Ad landing pages: one per ad, configured in lib/ad-landings.ts. The Model
 * Lab set (2026-12-08) uses the "model_lab" body below; the career-map set
 * (2026-12b) uses the "career_map" and "offer" templates
 * (components/ad-landing/ad-landing-template.tsx). Noindexed and out of the
 * sitemap. Each logs landing_page_viewed / landing_cta_clicked with
 * landing_variant ad_{id}, and every CTA carries the visit's utm/ad
 * parameters forward. A page whose counted title is under its floor 404s.
 */

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return AD_LANDINGS.map((landing) => ({ slug: landing.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const landing = getAdLanding(slug);
  if (!landing) return { robots: { index: false, follow: false } };
  const url = `${getSiteUrl()}/lp/${landing.slug}`;
  const title = `${landing.metaTitle} | ${BRAND_NAME}`;
  return {
    title,
    description: landing.metaDescription,
    alternates: { canonical: url },
    robots: { index: false, follow: true },
    openGraph: { type: "website", title, description: landing.metaDescription, url, siteName: BRAND_NAME },
  };
}

const STEPS = [
  {
    title: "Start with your map (optional, free)",
    body: "Not sure where to start? Paste your résumé and the free Career Map shows the job titles employers post for your work and the gaps to close first.",
  },
  {
    title: "Bring your samples",
    body: "Paste in at least five pieces of your own writing: emails, briefs, specs, replies (six or more also unlocks a held-out test). Strip client names and anything confidential first.",
  },
  {
    title: "Train it",
    body: "Use our hands-on fine-tuning studio to train a LoRA adapter on a small open model with your samples. You see the loss curve as it learns.",
  },
  {
    title: "Test it against the base",
    body: "Run a held-out test and side-by-side prompts against the untuned model. Keep the results to walk through in interviews.",
  },
] as const;

const BUILDS = [
  { field: "Marketing", title: "Campaign-brief writer", body: "Trained on your past briefs and launch emails." },
  { field: "Product management", title: "Spec reviewer", body: "Trained on your PRDs to flag gaps the way you would." },
  { field: "Design", title: "UX-copy model", body: "Trained on your microcopy and style notes." },
  { field: "Support and ops", title: "Reply drafter", body: "Trained on answers you wrote that customers rated well." },
] as const;

const MARKETING_BUILDS = [
  { field: "Briefs", title: "Campaign-brief writer", body: "Trained on briefs you wrote, so drafts open the way yours do." },
  { field: "Launches", title: "Launch-email drafter", body: "Trained on announcement emails your team approved." },
  { field: "Social", title: "Post rewriter", body: "Trained on your best posts to keep one voice across channels." },
  { field: "Résumé", title: "A line you can defend", body: "\"Fine-tuned an open model on 30 of my campaign briefs and tested it against the base model.\"" },
] as const;

const FAQS = [
  {
    question: "Can I really train a model today?",
    answer:
      "Yes. Get the 90-Day Career Switch ($99 one-time for 90 days), open the fine-tuning studio, add at least five samples of your own writing, and train.",
  },
  {
    question: "Do I need to code?",
    answer: "No. Guided steps and an AI coach walk you through every stage in plain language, so you can explain what happened in an interview.",
  },
  {
    question: "Is it real fine-tuning or a prompt trick?",
    answer:
      "Real fine-tuning. It trains a LoRA adapter on an open-weight model, so the model's weights change. Each run shows the base model and training settings it used.",
  },
  {
    question: "What does it cost?",
    answer: `The Career Map is free. Full access is ${LANDING_PRICING.paid.price} one-time for 90 days (no subscription, 7-day money-back guarantee). Prefer monthly? $49.99/mo with a 7-day trial.`,
  },
  {
    question: "What can I upload?",
    answer: "Only work you have the right to use. Remove client names and anything your employer marked confidential before you train.",
  },
] as const;

function ExampleCard({ landing }: { landing: AdLanding }) {
  const marketing = landing.role === "marketing";
  return (
    <div className="rm-card rm-card--raised rm-stack" style={{ gap: 16 }} aria-label="Example comparison">
      <div className="rm-row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <div>
          <p className="rm-kicker rm-kicker--muted">Same prompt, two models</p>
          <p className="rm-h3" style={{ margin: 0 }}>{marketing ? "Campaign-brief writer" : "Launch-email writer"}</p>
        </div>
        <span className="rm-chip">Illustrative example</span>
      </div>
      <p className="rm-p" style={{ margin: 0 }}>
        Prompt:{" "}
        <strong>
          {marketing ? "Write the brief for our spring re-engagement email." : "Announce our new team-calendar feature to existing customers."}
        </strong>
      </p>
      <div className="rm-row" style={{ flexWrap: "wrap", gap: 12, alignItems: "stretch" }}>
        <div className="rm-card" style={{ flex: "1 1 200px" }}>
          <p className="rm-kicker rm-kicker--muted">Base model</p>
          <p className="rm-p" style={{ margin: 0 }}>
            {marketing
              ? "This comprehensive brief outlines a strategic, multi-channel approach to re-engaging valued customers..."
              : "We are excited to announce an innovative new feature that will revolutionize the way your team collaborates..."}
          </p>
        </div>
        <div className="rm-card rm-card--accent" style={{ flex: "1 1 200px" }}>
          <p className="rm-kicker">Your model</p>
          <p className="rm-p" style={{ margin: 0 }}>
            {marketing
              ? "Goal: win back 90-day lapsed buyers. One offer, one email, one test: subject line A vs B. Due Friday."
              : "Your team's calendars now live in one place. Open Schedule, click Team, done."}
          </p>
        </div>
      </div>
      <p className="rm-small" style={{ margin: 0 }}>Illustrative example, not a real training run.</p>
    </div>
  );
}

function StepsCard({ threeSteps = false }: { threeSteps?: boolean }) {
  return (
    <div className="rm-card rm-card--raised rm-stack" style={{ gap: 12 }} aria-label="How model training works">
      <p className="rm-kicker rm-kicker--muted">How custom training works</p>
      {(threeSteps
        ? [
            "Add 5+ samples of your writing (6+ unlocks the held-out test)",
            "Train a LoRA adapter on a small open model and watch the loss curve",
            "Test it against the base: a held-out test and any prompt side by side",
          ]
        : [
            "Add 5+ samples of your writing (6+ unlocks the held-out test)",
            "Train a LoRA adapter on a small open model",
            "Watch the loss curve, then run a held-out test",
            "Compare your model with the base on any prompt",
          ]).map((line, index) => (
        <div key={line} className="rm-row" style={{ gap: 12, alignItems: "baseline" }}>
          <span className="rm-h3 rm-accent" aria-hidden="true">{index + 1}</span>
          <p className="rm-p" style={{ margin: 0 }}>{line}</p>
        </div>
      ))}
    </div>
  );
}

type SearchParams = Record<string, string | string[] | undefined>;

/** Hero actions for a career_map / offer page. */
function templateActions(landing: AdLanding, signedIn: boolean, query: SearchParams) {
  const carry = (href: string) => withCarriedQuery(href, query);
  const mapHref = carry(adLandingCareerMapHref({ id: landing.id }));
  if (landing.primaryCta === "offer") {
    return {
      primary: {
        href: carry(signedIn ? AD_LANDING_OFFER_SIGNED_IN_HREF : AD_LANDING_OFFER_HREF),
        label: landing.ctaLabel ?? (signedIn ? "Continue to checkout" : CAREER_MAP_OFFER_CTA),
        agent: "start-pass-90d",
      },
      secondary: { href: mapHref, label: "Start with the free Career Map" },
      monthly: { href: carry(signedIn ? PRICING_MONTHLY_SIGNED_IN_HREF : PRICING_MONTHLY_SIGNUP_HREF), label: LANDING_PRICING.paid.monthlyFallback },
    };
  }
  if (landing.primaryCta === "connector") {
    return {
      primary: { href: carry(AD_LANDING_CONNECTOR_HREF), label: landing.ctaLabel ?? "Add the connector", agent: "open-mcp-docs" },
      secondary: { href: mapHref, label: "Or map your résumé, free" },
      monthly: null,
    };
  }
  return {
    primary: { href: carry(adLandingCareerMapHref(landing)), label: landing.ctaLabel ?? "Map my career, free", agent: "start-career-map" },
    // No secondary button: "See a sample Career Map" went to /#example, which
    // took ad visitors off their matched page onto the home page (2026-12-11).
    secondary: null,
    monthly: null,
  };
}

export default async function AdLandingPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<SearchParams>;
}) {
  const { slug } = await params;
  const landing = getAdLanding(slug);
  if (!landing) notFound();
  const query: SearchParams = (await searchParams?.catch(() => ({}))) ?? {};

  const seed = await getAuthSeed().catch(() => null);
  const signedIn = Boolean(seed?.userId);

  if (landing.template === "career_map" || landing.template === "offer") {
    await ensureLiveTitleCounts();
    // A counted title under its floor (10 shown, 25 as a headline) must not ship a stale number.
    if (!adLandingCountsOk(landing)) notFound();
    const actions = templateActions(landing, signedIn, query);
    return (
      <div className="rm" data-testid={`ad-landing-${landing.id}`} data-template={landing.template}>
        <HomePageTracking location={`lp_${landing.id}`} variant={adLandingVariant(landing)} />
        <ModelLabIntentClear />
        <RemapSiteHeader
          signedIn={signedIn}
          primaryAction={{ href: actions.primary.href, label: landing.template === "offer" ? CAREER_MAP_OFFER_NAME : "Start free", testId: "cta-lp-nav" }}
        />
        <AdLandingTemplateBody landing={landing} primary={actions.primary} secondary={actions.secondary} monthly={actions.monthly} signedIn={signedIn} />
        <RemapSiteFooter />
      </div>
    );
  }
  const paid = LANDING_PRICING.paid;
  const mapHref = withCarriedQuery(adLandingMapHref(landing), query);
  const trialHref = withCarriedQuery(signedIn ? AD_LANDING_SIGNED_IN_HREF : AD_LANDING_TRIAL_HREF, query);
  const primary =
    landing.primaryCta === "trial"
      ? { href: trialHref, label: signedIn ? MODEL_LAB_SIGNED_IN_LABEL : CAREER_MAP_OFFER_CTA, agent: "start-pass-90d" }
      : { href: mapHref, label: "Map my career, free", agent: "start-career-map" };
  const secondary =
    landing.primaryCta === "trial"
      ? { href: mapHref, label: "Or start with the free Career Map" }
      : { href: "#how", label: "See how it works" };
  const builds = landing.role === "marketing" ? MARKETING_BUILDS : BUILDS;
  // The "three steps" ad promises three steps: leave out the optional map step there.
  const steps = landing.id === "three_steps" ? STEPS.slice(1) : STEPS;

  return (
    <div className="rm" data-testid={`ad-landing-${landing.id}`}>
      <HomePageTracking location={`lp_${landing.id}`} variant={adLandingVariant(landing)} />
      <ModelLabIntentMarker />
      <RemapSiteHeader
        signedIn={signedIn}
        primaryAction={{ href: primary.href, label: landing.primaryCta === "trial" && !signedIn ? CAREER_MAP_OFFER_NAME : "Start free", testId: "cta-lp-nav" }}
      />
      <main>
        <section className={campaign.hero}>
          <div className="rm-container rm-split" style={{ alignItems: "center" }}>
            <div className="rm-stack" style={{ gap: 20 }}>
              <span className="rm-chip rm-chip--green" style={{ alignSelf: "flex-start" }}>{landing.chip}</span>
              <h1 className="rm-h1">{landing.h1}</h1>
              <p className="rm-lede">{landing.lede}</p>
              <div className="rm-row" style={{ flexWrap: "wrap", gap: 12 }}>
                <a
                  href={primary.href}
                  className="rm-btn rm-btn--primary rm-btn--lg"
                  data-testid="cta-lp-hero"
                  data-cta-location="hero"
                  data-agent-action={primary.agent}
                >
                  {primary.label}
                </a>
                <a href={secondary.href} className="rm-btn rm-btn--secondary rm-btn--lg" data-cta-location="hero_secondary">
                  {secondary.label}
                </a>
              </div>
              <p className="rm-small">
                {landing.primaryCta === "trial"
                  ? "$99 one-time for 90 days · no subscription · 7-day money-back guarantee. The Career Map is free and needs no account."
                  : "No coding. The Career Map is free and needs no account."}
              </p>
            </div>
            <CampaignExample slug={landing.slug}>{landing.showExample ? <ExampleCard landing={landing} /> : <StepsCard threeSteps={landing.id === "three_steps"} />}</CampaignExample>
          </div>
        </section>

        <section className="rm-band rm-section">
          <div className="rm-container rm-split">
            <h2 className="rm-h2">How your model learns from examples</h2>
            <p className="rm-lede">
              Train a small set of weights called a LoRA adapter on an open model. Then give the original and tuned models the same task. Compare what changed and save both answers to show in an interview.
            </p>
          </div>
        </section>

        <section id="how" className="rm-section">
          <div className="rm-container rm-stack" style={{ gap: 28 }}>
            <div className="rm-stack" style={{ gap: 8 }}>
              <p className="rm-kicker">How it works</p>
              <h2 className="rm-h2">From your old work to a model you trained</h2>
            </div>
            <ol className="rm-row" style={{ flexWrap: "wrap", gap: 16, listStyle: "none", padding: 0, margin: 0, alignItems: "stretch" }}>
              {steps.map((step, index) => (
                <li key={step.title} className="rm-card rm-stack" style={{ flex: "1 1 220px", gap: 8 }}>
                  <span className="rm-h2 rm-accent" aria-hidden="true">{index + 1}</span>
                  <h3 className="rm-h4" style={{ margin: 0 }}>{step.title}</h3>
                  <p className="rm-p" style={{ margin: 0 }}>{step.body}</p>
                </li>
              ))}
            </ol>
            <p className="rm-small">
              {landing.id === "three_steps"
                ? "All three are included in your 90-Day Career Switch ($99 one-time, 7-day money-back guarantee)."
                : "Step 1 is free and needs no account. Steps 2 to 4 are included in the 90-Day Career Switch ($99 one-time for 90 days)."}
            </p>
          </div>
        </section>

        <section className="rm-section">
          <div className="rm-container rm-stack" style={{ gap: 24 }}>
            <div className="rm-stack" style={{ gap: 8 }}>
              <p className="rm-kicker">What you build</p>
              <h2 className="rm-h2">
                {landing.role === "marketing" ? "Models that write like your marketing, because they learned from it" : "A model that sounds like your field, because it learned from your work"}
              </h2>
            </div>
            <div className="rm-row" style={{ flexWrap: "wrap", gap: 16, alignItems: "stretch" }}>
              {builds.map((build) => (
                <div key={build.title} className="rm-card rm-stack" style={{ flex: "1 1 240px", gap: 6 }}>
                  <p className="rm-kicker rm-kicker--muted">{build.field}</p>
                  <h3 className="rm-h4" style={{ margin: 0 }}>{build.title}</h3>
                  <p className="rm-p" style={{ margin: 0 }}>{build.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="pricing" className="rm-section">
          <div className="rm-container rm-split" style={{ alignItems: "center" }}>
            <div className="rm-stack" style={{ gap: 10 }}>
              <p className="rm-kicker">Pricing</p>
              <h2 className="rm-h2">The map is free. 90-Day Career Switch is one payment.</h2>
              <p className="rm-lede">
                Get your own public portfolio site, verified skill badges, guided skill modules with an AI coach, weekly build logs, and custom model training for 90 days.
              </p>
            </div>
            <div className="rm-card rm-card--raised rm-stack" style={{ gap: 14 }}>
              <p className="rm-h1" style={{ margin: 0 }}>
                {paid.price} <span className="rm-p">{paid.cadence}</span>
              </p>
              <p className="rm-small" style={{ margin: 0 }}>{paid.guaranteeNote}</p>
              <a href={primary.href} className="rm-btn rm-btn--primary" style={{ alignSelf: "flex-start" }} data-testid="cta-lp-pricing" data-cta-location="pricing">
                {primary.label}
              </a>
              <p className="rm-small" style={{ margin: 0 }}>{paid.monthlyFallback}</p>
            </div>
          </div>
        </section>

        <section id="faq" className="rm-section">
          <div className="rm-container rm-container--narrow rm-stack" style={{ gap: 12 }}>
            <h2 className="rm-h2">Questions</h2>
            <div className="rm-divider-list">
              {FAQS.map((faq) => (
                <div key={faq.question} className="rm-stack" style={{ gap: 6 }}>
                  <h3 className="rm-h4" style={{ margin: 0 }}>{faq.question}</h3>
                  <p className="rm-p" style={{ margin: 0 }}>{faq.answer}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="rm-band rm-section">
          <div className="rm-container rm-row" style={{ flexWrap: "wrap", gap: 24, justifyContent: "space-between", alignItems: "center" }}>
            <h2 className="rm-h2" style={{ flex: "1 1 420px", margin: 0 }}>Your experience isn&apos;t obsolete. Train it into a model.</h2>
            <a href={primary.href} className="rm-btn rm-btn--primary rm-btn--lg" data-testid="cta-lp-footer" data-cta-location="footer_band">
              {primary.label}
            </a>
          </div>
        </section>
      </main>
      <RemapSiteFooter />
    </div>
  );
}
