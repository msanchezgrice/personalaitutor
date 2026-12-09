import React from "react";
import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { VignetteLibrary } from "@/components/vignettes/vignette-library";
import { getAuthSeed } from "@/lib/auth";
import { buildBreadcrumbLd, toSafeJsonLd } from "@/lib/seo-schema";
import { BRAND_NAME, DEFAULT_OG_IMAGES, getSiteUrl } from "@/lib/site";
import { VIGNETTES, listVignetteIndustries, toVignetteSummary } from "@/lib/vignettes/catalog";
import styles from "@/components/vignettes/vignettes.module.css";

export const dynamic = "force-dynamic";

const TITLE = `Interactive AI workplace vignettes: practice catching AI mistakes | ${BRAND_NAME}`;
const DESCRIPTION =
  "Eight realistic work scenarios from healthcare, insurance, retail, public sector, banking and manufacturing. Find the flaws in an AI draft, write the rule that fixes it and get an instant 4-part rubric score. Free, no account needed.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${getSiteUrl()}/vignettes` },
  openGraph: { type: "website", title: TITLE, description: DESCRIPTION, url: `${getSiteUrl()}/vignettes`, siteName: BRAND_NAME, images: DEFAULT_OG_IMAGES },
};

export default async function VignettesPage() {
  const seed = await getAuthSeed().catch(() => null);
  const signedIn = Boolean(seed?.userId);
  const breadcrumbLd = buildBreadcrumbLd([
    { name: "Home", path: "/" },
    { name: "AI workplace vignettes", path: "/vignettes" },
  ]);

  return (
    <div className="rm">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toSafeJsonLd(breadcrumbLd) }} />
      <RemapSiteHeader signedIn={signedIn} />
      <main>
        <section className={`rm-container ${styles.hero}`} aria-labelledby="vignettes-title">
          <p className="rm-kicker">Interactive vignettes · free</p>
          <h1 id="vignettes-title" className={`rm-h1 ${styles.heroH1}`}>
            Practice the part of AI work that matters: catching what it gets wrong.
          </h1>
          <p className="rm-lede">
            Each vignette drops you into a real job with a messy artifact and an AI draft that looks finished. Find the planted flaws,
            write the rule that stops them and decide where a person has to sign off.
          </p>
          <div className={styles.howRow}>
            <div className={styles.howStep}>
              <strong>1. Read the brief</strong>
              <span className="rm-small">Your role, the stakes, the deliverable.</span>
            </div>
            <div className={styles.howStep}>
              <strong>2. Inspect the artifact</strong>
              <span className="rm-small">Tables, policy text and the AI&apos;s draft.</span>
            </div>
            <div className={styles.howStep}>
              <strong>3. Write your decision</strong>
              <span className="rm-small">Flaws, the fixed prompt or rule, human checkpoints.</span>
            </div>
            <div className={styles.howStep}>
              <strong>4. Get scored</strong>
              <span className="rm-small">Four dimensions, 25 points each, plus a reference answer.</span>
            </div>
          </div>
        </section>
        <section className={`rm-container ${styles.pageBody}`} aria-label="Vignette library">
          <VignetteLibrary vignettes={VIGNETTES.map(toVignetteSummary)} industries={listVignetteIndustries()} />
        </section>
      </main>
      <RemapSiteFooter />
    </div>
  );
}
