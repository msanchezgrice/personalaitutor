import React from "react";
import type { Metadata } from "next";
import { careerCatalogTotals } from "@aitutor/shared";
import { CareerMapInput } from "@/components/career-map/career-map-input";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { adLandingMapPlaceholder, getAdLandingById } from "@/lib/ad-landings";
import { getAuthSeed } from "@/lib/auth";
import { CAREER_MAP_OFFER_CTA, MODEL_LAB_SIGNED_IN_LABEL } from "@/lib/career-map/constants";
import { MODEL_LAB_SIGNED_IN_HREF, MODEL_LAB_TRIAL_HREF, isModelLabFrom } from "@/lib/model-lab/intent";
import { buildBreadcrumbLd, buildWebApplicationLd, toSafeJsonLd } from "@/lib/seo-schema";
import { BRAND_NAME, DEFAULT_OG_IMAGES, getSiteUrl } from "@/lib/site";
import styles from "@/components/career-map/career-map.module.css";

export const dynamic = "force-dynamic";

const TITLE = `Free Career Map | Find your next job title | ${BRAND_NAME}`;
const DESCRIPTION =
  "Paste your résumé, upload it, or describe your last job. We match what you did to 4 job titles employers post, with quoted résumé lines and suggested LinkedIn and Indeed search strings. Free, no account needed.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${getSiteUrl()}/map` },
  openGraph: { type: "website", title: TITLE, description: DESCRIPTION, url: `${getSiteUrl()}/map`, siteName: BRAND_NAME, images: DEFAULT_OG_IMAGES },
};

function first(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export default async function CareerMapInputPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const seed = await getAuthSeed().catch(() => null);
  const from = first(params.from);
  const startWithUpload = first(params.upload) === "1";
  const fromModelLab = isModelLabFrom(from);
  const signedIn = Boolean(seed?.userId);
  const totals = careerCatalogTotals();

  const appLd = buildWebApplicationLd({
    name: `${BRAND_NAME} Career Map`,
    description: DESCRIPTION,
    path: "/map",
    featureList: [
      "Résumé and experience matching to 4 job titles employers post",
      "Quoted résumé lines on every role card and suggested LinkedIn and Indeed search strings",
      "Skill gaps, sample project plan, and shareable career map link",
    ],
  });
  const breadcrumbLd = buildBreadcrumbLd([
    { name: "Home", path: "/" },
    { name: "Career Map", path: "/map" },
  ]);

  return (
    <div className={`rm ${styles.pageRoot}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toSafeJsonLd(appLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toSafeJsonLd(breadcrumbLd) }} />
      <RemapSiteHeader signedIn={signedIn} hidePrimaryAction />
      <main className={styles.inputCanvas}>
        <section className={`rm-container ${styles.inputSection}`} aria-labelledby="career-map-input-title">
          <div className={styles.inputIntro}>
            <p className="rm-kicker">Free Career Map</p>
            <h1 id="career-map-input-title" className={`rm-h1 ${styles.inputH1}`}>
              What did you do before?
            </h1>
            <p className={`rm-lede ${styles.inputLede}`}>
              Get 4 job titles employers post, the experience that makes each a match, and links to search for openings.
            </p>
            {fromModelLab ? (
              <p className="rm-p" data-testid="career-map-model-lab-note" style={{ marginTop: 12 }}>
                Your map includes a project idea for your new role. Already have one?{" "}
                <a href={signedIn ? MODEL_LAB_SIGNED_IN_HREF : MODEL_LAB_TRIAL_HREF} data-testid="career-map-model-lab-skip">
                  {signedIn ? MODEL_LAB_SIGNED_IN_LABEL : CAREER_MAP_OFFER_CTA}
                </a>
                .
              </p>
            ) : null}
          </div>
          <div className={styles.inputPanel}>
            <CareerMapInput from={from} startWithUpload={startWithUpload} lp={first(params.lp)} chip={first(params.chip)} placeholder={from === "lp" ? adLandingMapPlaceholder(getAdLandingById(first(params.lp))) : null} />
            <p className="rm-small" style={{ marginTop: 12 }} data-testid="career-map-privacy-link">
              <a href="/practice" className={styles.privacyLink}>Try a free task without a résumé →</a><br />
              Learn how we handle your information in the{" "}
              <a href="/privacy#career-map" className={styles.privacyLink}>
                Privacy Policy
              </a>
            </p>
          </div>
          <div className={styles.inputSteps}>
            <ol className={styles.steps} aria-label="What you get">
              <li className={styles.step}>
                <span className={styles.stepNum} aria-hidden="true">
                  1
                </span>
                <span>
                  <span className={styles.stepTitle}>4 matched job titles</span>
                  We compare your work with {totals.postedTitles} posted job titles in {totals.families} job families across {totals.fields} fields.
                </span>
              </li>
              <li className={styles.step}>
                <span className={styles.stepNum} aria-hidden="true">
                  2
                </span>
                <span>
                  <span className={styles.stepTitle}>Why each role fits</span>
                  See the lines that led to each match and search for that title on LinkedIn and Indeed.
                </span>
              </li>
              <li className={styles.step}>
                <span className={styles.stepNum} aria-hidden="true">
                  3
                </span>
                <span>
                  <span className={styles.stepTitle}>What to practice next</span>
                  <a href="/practice">Try a free 90-second task</a> to check an AI draft. Explore a{" "}
                  <a href="/u/demo">sample project</a> or see a{" "}
                  <a href="/verify/demo-ai-workflow-ops">verified skill badge</a>.
                </span>
              </li>
            </ol>
          </div>
        </section>
      </main>
      <RemapSiteFooter />
    </div>
  );
}
