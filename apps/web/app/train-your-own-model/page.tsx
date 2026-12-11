import React from "react";
import type { Metadata } from "next";
import { HomePageTracking } from "@/components/home-page-tracking";
import { ModelLabIntentMarker } from "@/components/model-lab/model-lab-intent-marker";
import { MODEL_LAB_SIGNED_IN_HREF, MODEL_LAB_TRIAL_HREF } from "@/lib/model-lab/intent";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { LANDING_PRICING } from "@/components/landing/landing-content";
import { CAREER_MAP_OFFER_CTA, CAREER_MAP_OFFER_NAME, MODEL_LAB_SIGNED_IN_LABEL } from "@/lib/career-map/constants";
import { getAuthSeed } from "@/lib/auth";
import { BRAND_NAME, getSiteUrl } from "@/lib/site";

/**
 * Landing page variant B for the paid-ads split test (2026-12-08): the
 * technical "train your own model" angle. Variant A is the career-map home
 * page at "/". Ads send traffic to one or the other; both log
 * `landing_page_viewed` and `landing_cta_clicked` with a `landing_variant`
 * property so the funnel can be compared.
 *
 * Real LoRA fine-tuning on River is live inside the hands-on AI studio since
 * 2026-12-08. The main CTA leads with the 90-Day Career Switch pass ($99
 * one-time); the free Career Map is the second button. Kept out of the sitemap
 * and noindexed: it is an ad landing page, not a search page.
 */

export const dynamic = "force-dynamic";

const PATH = "/train-your-own-model";
const TITLE = `Train an AI model on your own work | ${BRAND_NAME}`;
const DESCRIPTION =
  "Learn what fine-tuning really is, then train a small open model on your own work and show the result. Not sure what to train? A free Career Map picks the model worth building.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${getSiteUrl()}${PATH}` },
  robots: { index: false, follow: true },
  openGraph: { type: "website", title: TITLE, description: DESCRIPTION, url: `${getSiteUrl()}${PATH}`, siteName: BRAND_NAME },
};

const MAP_HREF = "/map?from=model_lab";

const STEPS = [
  {
    title: "Pick a target job (optional, free)",
    body: "Not sure what to train? The free Career Map reads your résumé and names the AI-era title your work fits, and the model worth building for it.",
  },
  {
    title: "Bring your samples",
    body: "Paste in five or more pieces of your own work: emails, briefs, specs, tickets. Strip client names and anything confidential first.",
  },
  {
    title: "Train and evaluate",
    body: "Fine-tune a small open model on those samples, then score it against the untuned base on prompts you choose.",
  },
  {
    title: "Show the proof",
    body: "Keep the held-out test and side-by-side results to walk through in interviews, and publish your custom AI model and build log on your public portfolio site.",
  },
] as const;

const BUILDS = [
  { field: "Marketing", title: "Campaign-brief writer", body: "Trained on your past briefs and launch emails." },
  { field: "Product management", title: "Spec reviewer", body: "Trained on your PRDs to flag gaps the way you would." },
  { field: "Design", title: "UX-copy model", body: "Trained on your microcopy and style notes." },
  { field: "Support and ops", title: "Reply drafter", body: "Trained on the answers you wrote that customers rated well." },
] as const;

const FAQS = [
  {
    question: "Can I train a model today?",
    answer:
      "Yes. Get the 90-Day Career Switch ($99 one-time for 90 days), open the fine-tuning studio, add at least five samples of your own writing, and train.",
  },
  {
    question: "Do I need to know how to code?",
    answer: "No. Guided steps and an AI coach walk you through each stage and explain what is happening, so you can talk about it in interviews.",
  },
  {
    question: "Is it real fine-tuning?",
    answer:
      "Yes. Our custom fine-tuning studio trains a LoRA adapter on an open-weight model, so the model's weights change. That is different from pasting examples into a prompt, and each run shows the base model and training settings it used.",
  },
  {
    question: "What can I upload?",
    answer: "Only work you have the right to use. Remove client names and anything your employer marked confidential before you train.",
  },
] as const;

export default async function TrainYourOwnModelPage() {
  const seed = await getAuthSeed().catch(() => null);
  const signedIn = Boolean(seed?.userId);
  const paid = LANDING_PRICING.paid;
  const trialHref = signedIn ? MODEL_LAB_SIGNED_IN_HREF : MODEL_LAB_TRIAL_HREF;
  const trialLabel = signedIn ? MODEL_LAB_SIGNED_IN_LABEL : CAREER_MAP_OFFER_CTA;

  return (
    <div className="rm" data-testid="train-model-landing">
      <HomePageTracking location="train_your_own_model" variant="train_model_technical" />
      <ModelLabIntentMarker />
      <RemapSiteHeader
        signedIn={signedIn}
        primaryAction={{ href: trialHref, label: signedIn ? "Open studio" : CAREER_MAP_OFFER_NAME, testId: "cta-train-model-nav" }}
      />
      <main>
        <section className="rm-section">
          <div className="rm-container rm-split" style={{ alignItems: "center" }}>
            <div className="rm-stack" style={{ gap: 20 }}>
              <span className="rm-chip rm-chip--green" style={{ alignSelf: "flex-start" }}>
                90-Day Career Switch · $99 one-time
              </span>
              <h1 className="rm-h1">Train a real AI model on your own work.</h1>
              <p className="rm-lede">
                Saying you&apos;ve fine-tuned a model beats saying you&apos;ve read about it. Train one in our hands-on AI studio on your own emails, briefs or
                specs, then test it against the untuned base. Not sure what to train? A free Career Map picks the model worth building.
              </p>
              <div className="rm-row" style={{ flexWrap: "wrap", gap: 12 }}>
                <a
                  href={trialHref}
                  className="rm-btn rm-btn--primary rm-btn--lg"
                  data-testid="cta-train-model-hero"
                  data-cta-location="hero"
                  data-agent-action="start-pass-90d"
                >
                  {trialLabel}
                </a>
                <a href={MAP_HREF} className="rm-btn rm-btn--secondary rm-btn--lg" data-cta-location="hero_secondary">
                  Or map my career, free
                </a>
              </div>
              <p className="rm-small">
                No coding. $99 one-time for 90 days (no subscription, 7-day money-back guarantee). The Career Map is free and needs no account.
              </p>
            </div>

            <div className="rm-card rm-card--raised rm-stack" style={{ gap: 16 }} aria-label="Example model card">
              <div className="rm-row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
                <div>
                  <p className="rm-kicker rm-kicker--muted">Example model card</p>
                  <p className="rm-h3" style={{ margin: 0 }}>Launch-email writer</p>
                </div>
                <span className="rm-chip">Illustration</span>
              </div>
              <dl className="rm-row" style={{ flexWrap: "wrap", gap: 10, margin: 0 }}>
                <div className="rm-card" style={{ flex: "1 1 120px", padding: 10 }}>
                  <dt className="rm-small">Method</dt>
                  <dd style={{ margin: 0, fontWeight: 600 }}>LoRA fine-tune</dd>
                </div>
                <div className="rm-card" style={{ flex: "1 1 120px", padding: 10 }}>
                  <dt className="rm-small">Base model</dt>
                  <dd style={{ margin: 0, fontWeight: 600 }}>Small open model</dd>
                </div>
                <div className="rm-card" style={{ flex: "1 1 120px", padding: 10 }}>
                  <dt className="rm-small">Samples</dt>
                  <dd style={{ margin: 0, fontWeight: 600 }}>24 emails</dd>
                </div>
              </dl>
              <p className="rm-p" style={{ margin: 0 }}>
                Prompt: <strong>Announce our new team-calendar feature to existing customers.</strong>
              </p>
              <div className="rm-row" style={{ flexWrap: "wrap", gap: 12, alignItems: "stretch" }}>
                <div className="rm-card" style={{ flex: "1 1 200px" }}>
                  <p className="rm-kicker rm-kicker--muted">Base model</p>
                  <p className="rm-p" style={{ margin: 0 }}>
                    We are excited to announce an innovative new feature that will revolutionize the way your team collaborates...
                  </p>
                </div>
                <div className="rm-card rm-card--accent" style={{ flex: "1 1 200px" }}>
                  <p className="rm-kicker">Your model</p>
                  <p className="rm-p" style={{ margin: 0 }}>
                    Your team&apos;s calendars now live in one place. Open Schedule, click Team, done. Here&apos;s the 40-second tour.
                  </p>
                </div>
              </div>
              <p className="rm-small" style={{ margin: 0 }}>
                Illustrative example, not a real training run. Every published model card will state its method, base model and sample count.
              </p>
            </div>
          </div>
        </section>

        <section className="rm-band rm-section">
          <div className="rm-container rm-split">
            <h2 className="rm-h2">Real fine-tuning, not a prompt trick.</h2>
            <p className="rm-lede">
              Most &quot;custom AI&quot; demos paste your examples into a prompt. Fine-tuning changes the model&apos;s weights: you train a LoRA adapter on
              an open model, test it against the untuned base, and can explain every step in an interview.
            </p>
          </div>
        </section>

        <section id="how" className="rm-section">
          <div className="rm-container rm-stack" style={{ gap: 28 }}>
            <div className="rm-stack" style={{ gap: 8 }}>
              <p className="rm-kicker">How it works</p>
              <h2 className="rm-h2">From your old work to a model you trained, in four steps</h2>
            </div>
            <ol className="rm-row" style={{ flexWrap: "wrap", gap: 16, listStyle: "none", padding: 0, margin: 0, alignItems: "stretch" }}>
              {STEPS.map((step, index) => (
                <li key={step.title} className="rm-card rm-stack" style={{ flex: "1 1 220px", gap: 8 }}>
                  <span className="rm-h2 rm-accent" aria-hidden="true">{index + 1}</span>
                  <h3 className="rm-h4" style={{ margin: 0 }}>{step.title}</h3>
                  <p className="rm-p" style={{ margin: 0 }}>{step.body}</p>
                </li>
              ))}
            </ol>
            <p className="rm-small">Step 1 is free and needs no account. Steps 2 to 4 are included in your 90-Day Career Switch ($99 one-time).</p>
          </div>
        </section>

        <section className="rm-section">
          <div className="rm-container rm-stack" style={{ gap: 24 }}>
            <div className="rm-stack" style={{ gap: 8 }}>
              <p className="rm-kicker">What you build</p>
              <h2 className="rm-h2">A model that sounds like your field, because it learned from your work</h2>
            </div>
            <div className="rm-row" style={{ flexWrap: "wrap", gap: 16, alignItems: "stretch" }}>
              {BUILDS.map((build) => (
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
                Includes your own public portfolio site, verified skill badges, guided skill modules with an AI coach, weekly build logs, and custom model training for 90 days.
              </p>
            </div>
            <div className="rm-card rm-card--raised rm-stack" style={{ gap: 14 }}>
              <p className="rm-h1" style={{ margin: 0 }}>
                {paid.price} <span className="rm-p">{paid.cadence}</span>
              </p>
              <p className="rm-small" style={{ margin: 0 }}>{paid.guaranteeNote}</p>
              <a href={trialHref} className="rm-btn rm-btn--primary" style={{ alignSelf: "flex-start" }} data-testid="cta-train-model-pricing" data-cta-location="pricing">
                {trialLabel}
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
            <a href={trialHref} className="rm-btn rm-btn--primary rm-btn--lg" data-testid="cta-train-model-footer" data-cta-location="footer_band">
              {trialLabel}
            </a>
          </div>
        </section>
      </main>
      <RemapSiteFooter />
    </div>
  );
}
