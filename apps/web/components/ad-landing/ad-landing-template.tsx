import React from "react";
import { CampaignExample } from "@/components/ad-landing/campaign-example";
import campaign from "@/components/ad-landing/campaign.module.css";
import { CAREER_MAP_TYPICAL_TIME_SENTENCE, VOICE_MODEL_METHOD_LABEL, formatIsoDate, formatPostingCount, getTitleCount } from "@aitutor/shared";
import { LANDING_PROOF } from "@/components/landing/landing-content";
import { PricingPlans } from "@/components/landing/pricing-plans";
import landingStyles from "@/components/landing/landing.module.css";
import { COUNT_METHOD_LINE } from "@/lib/career-catalog/pages";
import { fillAdLandingCopy, type AdLanding, type AdLandingProof } from "@/lib/ad-landings";

/**
 * Body of a "career_map" or "offer" ad page (brief B.1): hero (chip, h1,
 * subhead, bullets, CTA + secondary link), the proof element, a 3-step strip,
 * the pricing block, three FAQs and a footer band. Every count is read from
 * the counts snapshot when the page renders, always with its check date.
 * Examples are fictional and labelled.
 */

export type AdLandingAction = { href: string; label: string; agent: string };

const STEPS: Record<"career_map" | "offer" | "connector", Array<{ title: string; body: string }>> = {
  career_map: [
    { title: "Paste your résumé", body: "Or upload it, or describe your last job. No account needed." },
    {
      title: "Get 4 posted titles",
      body: "Your best fit and three alternates, each with the résumé lines behind it, a dated US posting count and job searches.",
    },
    { title: "Build the proof (optional)", body: "The 90-Day Career Switch adds your own site, a live proof tool and verified badges. $99 once." },
  ],
  offer: [
    { title: "Create your account", body: "Then checkout for the 90-Day Career Switch: $99 once, no subscription." },
    { title: "Build for 90 days", body: "Guided modules, an AI coach that knows your Career Map, your own site and a live proof tool." },
    { title: "Keep what you earned", body: "Your verified badges and a read-only site stay live after the 90 days." },
  ],
  connector: [
    { title: "Add the connector", body: "Point your AI assistant at our read-only server. No account and no key." },
    { title: "Ask in plain words", body: "Describe your work or name a title. It answers with titles employers post." },
    { title: "Check the counts", body: "Every count comes with its date and a link to the title's page." },
  ],
};

const FAQS: Record<"career_map" | "offer" | "connector", Array<{ question: string; answer: string }>> = {
  career_map: [
    { question: "Is the Career Map really free?", answer: `Yes. No account and no card. Paste your résumé and your map is drawn while you wait. ${CAREER_MAP_TYPICAL_TIME_SENTENCE}` },
    {
      question: "Where do the counts come from?",
      answer: `${COUNT_METHOD_LINE} Each count carries the date it was checked. It counts postings that used the title, nothing more.`,
    },
    {
      question: "Who sees my map?",
      answer: "Only people you send its private link to. You can delete it any time. Your public site, if you build one, never shows your previous title or how your map translated it.",
    },
  ],
  offer: [
    {
      question: "Is it a subscription?",
      answer: "No. The 90-Day Career Switch is $99 once for 90 days, with a 7-day money-back guarantee. Prefer monthly? $49.99/mo with a 7-day trial.",
    },
    { question: "Do I need to code?", answer: "No. Guided steps and an AI coach walk you through every stage in plain language." },
    {
      question: "What stays public after 90 days?",
      answer: "Your earned badges and a read-only version of your site. Your Career Map stays private unless you share its link.",
    },
  ],
  connector: [
    { question: "Does it store what I ask?", answer: "No. The server is read-only and never logs or stores what you send it." },
    {
      question: "Where do the counts come from?",
      answer: `${COUNT_METHOD_LINE} Each count carries the date it was checked. It counts postings that used the title, nothing more.`,
    },
    { question: "Do I need an account?", answer: "No. No account, no key and no session." },
  ],
};

function stepsKind(landing: AdLanding): "career_map" | "offer" | "connector" {
  if (landing.primaryCta === "connector") return "connector";
  return landing.template === "offer" ? "offer" : "career_map";
}

function ExampleChip({ label = "Example" }: { label?: string }) {
  return <span className="rm-chip">{label}</span>;
}

function RouteProof({ proof }: { proof: Extract<AdLandingProof, { kind: "route" }> }) {
  const toCount = formatPostingCount(proof.to);
  if (!toCount) throw new Error(`AD_LANDING_COUNT_MISSING:${proof.to}`);
  return (
    <div className="rm-card rm-card--raised rm-stack" style={{ gap: 16 }} aria-label="Example route" data-testid="lp-proof-route">
      <ExampleChip label="Example route" />
      <div className="rm-row" style={{ gap: 12, alignItems: "stretch", flexWrap: "wrap" }}>
        <div className="rm-card" style={{ flex: "1 1 160px" }}>
          <p className="rm-kicker rm-kicker--muted">Before</p>
          <p className="rm-h4" style={{ margin: 0 }}>{proof.from}</p>
        </div>
        <span className="rm-h3 rm-accent" aria-hidden="true" style={{ alignSelf: "center" }}>→</span>
        <div className="rm-card rm-card--accent" style={{ flex: "1 1 160px" }}>
          <p className="rm-kicker">Posted as</p>
          <p className="rm-h4" style={{ margin: 0 }}>{proof.to}</p>
          <p className="rm-small" style={{ margin: "8px 0 0" }} data-testid="lp-proof-count">{toCount.label}</p>
        </div>
      </div>
      <p className="rm-small" style={{ margin: 0 }}>{proof.note} Your map reads your own résumé.</p>
    </div>
  );
}

function CountProof({ proof }: { proof: Extract<AdLandingProof, { kind: "count" }> }) {
  const entry = getTitleCount(proof.title);
  if (!entry) throw new Error(`AD_LANDING_COUNT_MISSING:${proof.title}`);
  return (
    <div className="rm-card rm-card--raised rm-stack" style={{ gap: 10 }} aria-label={`${proof.title} posting count`} data-testid="lp-proof-count">
      <p className="rm-kicker rm-kicker--muted">{proof.title}</p>
      <p className="rm-h1 rm-accent" style={{ margin: 0 }}>{entry.count.toLocaleString("en-US")}</p>
      <p className="rm-p" style={{ margin: 0 }}>
        US postings had this title in the last 30 days (checked {formatIsoDate(entry.checkedAt)}).
      </p>
      <p className="rm-small" style={{ margin: 0 }}>{COUNT_METHOD_LINE}</p>
      <a href={proof.rolePath} className="rm-small">See the {proof.title} page</a>
    </div>
  );
}

function PrivacyProof() {
  return (
    <div className="rm-stack" style={{ gap: 16 }} data-testid="lp-proof-privacy">
      <div className="rm-card rm-card--raised rm-stack" style={{ gap: 10 }} aria-label="Example of a private Career Map">
        <div className="rm-row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <p className="rm-kicker rm-kicker--muted" style={{ margin: 0 }}>Private · only you</p>
          <ExampleChip />
        </div>
        {["Planning go-to-market launches", "Writing lifecycle email programs"].map((now) => (
          <div key={now} className="rm-row" style={{ gap: 12, alignItems: "center" }}>
            <span
              aria-label="Your earlier wording, hidden"
              style={{ display: "inline-block", width: 120, height: 14, borderRadius: 7, background: "var(--rm-hairline, #e5e7eb)", filter: "blur(2px)" }}
            />
            <span className="rm-accent" aria-hidden="true">→</span>
            <span className="rm-p" style={{ margin: 0 }}>{now}</span>
          </div>
        ))}
      </div>
      <figure className={`${landingStyles.mock} ${landingStyles.siteMock}`} aria-label="Example of a public site" style={{ margin: 0 }}>
        <div className={landingStyles.browserBar}>
          <span className={landingStyles.browserUrl}>Public · yourname.myaiskilltutor.app</span>
          <ExampleChip />
        </div>
        <div className={landingStyles.siteBody}>
          <span className={landingStyles.siteName}>{LANDING_PROOF.site.name}</span>
          <span className={landingStyles.siteHeadline}>{LANDING_PROOF.site.headline}</span>
          <p className={landingStyles.siteBio}>Live proof tool · Verified skill badge</p>
        </div>
      </figure>
      <p className="rm-small" style={{ margin: 0 }}>{LANDING_PROOF.site.name} is fictional. Your map stays private unless you share its link.</p>
    </div>
  );
}

function OfferProof() {
  return (
    <div className="rm-card rm-card--raised rm-stack" style={{ gap: 12 }} data-testid="lp-proof-offer">
      <p className="rm-kicker rm-kicker--muted">See it before you pay</p>
      <a href={LANDING_PROOF.liveDemoHref} className="rm-p">Try a live proof tool →</a>
      <a href={LANDING_PROOF.badgeDemoHref} className="rm-p">Inspect a verified badge →</a>
      <p className="rm-small" style={{ margin: 0 }}>Both are public demos. No sign-in needed.</p>
    </div>
  );
}

function VoiceProof() {
  const model = LANDING_PROOF.model;
  return (
    <div className="rm-stack" style={{ gap: 12 }} data-testid="lp-proof-voice">
      <figure className={`${landingStyles.mock} ${landingStyles.cardMock}`} aria-label="Example of a voice model comparison" style={{ margin: 0 }}>
        <div className={landingStyles.modelHead}>
          <span className={landingStyles.modelName}>{model.name}</span>
          <ExampleChip />
        </div>
        <div className={landingStyles.modelBlock}>
          <span className={landingStyles.modelLabel}>{model.baseLabel}</span>
          <span className={landingStyles.modelBase}>{model.baseOutput}</span>
        </div>
        <div className={`${landingStyles.modelBlock} ${landingStyles.modelTuned}`}>
          <span className={`${landingStyles.modelLabel} ${landingStyles.modelLabelNew}`}>{model.name}</span>
          <span className={landingStyles.modelOutput}>{model.tunedOutput}</span>
        </div>
        <p className={`rm-small ${landingStyles.modelCard}`}>
          {model.tunedOn}. Method: {VOICE_MODEL_METHOD_LABEL}.
        </p>
      </figure>
      <a href={LANDING_PROOF.liveDemoHref} className="rm-small">See a live proof page →</a>
    </div>
  );
}

function ChatProof({ proof }: { proof: Extract<AdLandingProof, { kind: "chat" }> }) {
  const count = formatPostingCount(proof.title);
  if (!count) throw new Error(`AD_LANDING_COUNT_MISSING:${proof.title}`);
  return (
    <div className="rm-card rm-card--raised rm-stack" style={{ gap: 12 }} data-testid="lp-proof-chat">
      <div className="rm-row" style={{ justifyContent: "space-between", gap: 8 }}>
        <p className="rm-kicker rm-kicker--muted" style={{ margin: 0 }}>You ask</p>
        <ExampleChip label="Example answer" />
      </div>
      <p className="rm-p" style={{ margin: 0 }}>“{proof.question}”</p>
      <div className="rm-card rm-card--accent">
        <p className="rm-h4" style={{ margin: 0 }}>{proof.title}</p>
        <p className="rm-small" style={{ margin: "6px 0 0" }}>{count.label}</p>
      </div>
    </div>
  );
}

function Proof({ proof }: { proof: AdLandingProof | undefined }) {
  if (!proof) return null;
  switch (proof.kind) {
    case "route":
      return <RouteProof proof={proof} />;
    case "count":
      return <CountProof proof={proof} />;
    case "privacy":
      return <PrivacyProof />;
    case "offer":
      return <OfferProof />;
    case "voice":
      return <VoiceProof />;
    case "chat":
      return <ChatProof proof={proof} />;
    default:
      return null;
  }
}

export function AdLandingTemplateBody({
  landing,
  primary,
  secondary,
  monthly,
  signedIn,
}: {
  landing: AdLanding;
  primary: AdLandingAction;
  secondary: { href: string; label: string } | null;
  monthly: { href: string; label: string } | null;
  signedIn: boolean;
}) {
  const kind = stepsKind(landing);
  const h1 = fillAdLandingCopy(landing.h1, landing);
  const subhead = landing.subhead ? fillAdLandingCopy(landing.subhead, landing) : null;
  return (
    <main>
      <section className={campaign.hero}>
        <div className="rm-container rm-split" style={{ alignItems: "center" }}>
          <div className="rm-stack" style={{ gap: 20 }}>
            <span className="rm-chip rm-chip--green" style={{ alignSelf: "flex-start" }}>{landing.chip}</span>
            <h1 className="rm-h1">{h1}</h1>
            {subhead ? <p className="rm-lede">{subhead}</p> : null}
            {landing.bullets?.length ? (
              <ul className="rm-bullets" data-testid="lp-bullets">
                {landing.bullets.map((bullet) => (
                  <li key={bullet} className="rm-p">{fillAdLandingCopy(bullet, landing)}</li>
                ))}
              </ul>
            ) : null}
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
              {secondary ? (
                <a href={secondary.href} className="rm-btn rm-btn--secondary rm-btn--lg" data-cta-location="hero_secondary" data-testid="cta-lp-hero-secondary">
                  {secondary.label}
                </a>
              ) : null}
            </div>
            {monthly ? (
              <a href={monthly.href} className="rm-small" data-cta-location="hero_monthly" data-testid="cta-lp-monthly">
                {monthly.label}
              </a>
            ) : null}
          </div>
          <CampaignExample slug={landing.slug}><Proof proof={landing.proof} /></CampaignExample>
        </div>
      </section>

      <section id="how" className="rm-band rm-section">
        <div className="rm-container rm-stack" style={{ gap: 24 }}>
          <h2 className="rm-h2">How it works</h2>
          <ol className="rm-row" style={{ flexWrap: "wrap", gap: 16, listStyle: "none", padding: 0, margin: 0, alignItems: "stretch" }}>
            {STEPS[kind].map((step, index) => (
              <li key={step.title} className="rm-card rm-stack" style={{ flex: "1 1 220px", gap: 8 }}>
                <span className="rm-h2 rm-accent" aria-hidden="true">{index + 1}</span>
                <h3 className="rm-h4" style={{ margin: 0 }}>{step.title}</h3>
                <p className="rm-p" style={{ margin: 0 }}>{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="pricing" className="rm-section">
        <div className="rm-container rm-stack" style={{ gap: 20 }}>
          <h2 className="rm-h2">The map is free. Building the proof is one payment.</h2>
          <PricingPlans signedIn={signedIn} ctaLocation="lp_pricing" headingLevel="h3" />
        </div>
      </section>

      <section id="faq" className="rm-section">
        <div className="rm-container rm-container--narrow rm-stack" style={{ gap: 12 }}>
          <h2 className="rm-h2">Questions</h2>
          <div className="rm-divider-list">
            {FAQS[kind].map((faq) => (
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
          <h2 className="rm-h2" style={{ flex: "1 1 420px", margin: 0 }}>{h1}</h2>
          <a href={primary.href} className="rm-btn rm-btn--primary rm-btn--lg" data-testid="cta-lp-footer" data-cta-location="footer_band">
            {primary.label}
          </a>
        </div>
      </section>
    </main>
  );
}
