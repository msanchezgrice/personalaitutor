import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { VerifiedBadgesStrip } from "@/components/badges/verified-badges-strip";
import styles from "@/components/badges/badges.module.css";
import {
  DEMO_PRIMARY_BADGE_ID,
  getDemoBadges,
} from "@/lib/badges/demo-badges";
import { buildBadgeVerifyPath } from "@/lib/badges/types";
import { BRAND_NAME, getSiteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: `Verify a Skill Badge | ${BRAND_NAME}`,
  description: `Inspect publicly checkable Verified Skill Badges issued by ${BRAND_NAME}. Every badge links to completed tutor checkpoints and real proof artifacts.`,
  alternates: { canonical: "/verify" },
};

export default function VerifyIndexPage() {
  const demoBadges = getDemoBadges();
  const siteUrl = getSiteUrl();

  return (
    <div
      className="rm"
      style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}
      data-testid="verify-index-page"
    >
      <header className={styles.topbar}>
        <div className={`rm-container rm-container--narrow ${styles.topbarInner}`}>
          <Link href="/" className={styles.topbarBrand}>
            <img
              src="/assets/branding/logo-mark.svg"
              alt=""
              width={28}
              height={28}
            />
            <span>
              Credential verification · <strong>{BRAND_NAME}</strong>
            </span>
          </Link>
          <Link href="/map" className={styles.topbarLink}>
            Map your own career
          </Link>
        </div>
      </header>

      <main className="rm-container rm-container--narrow" style={{ flex: "1 0 auto" }}>
        <section className={styles.verifyMain}>
          <div className={styles.heroCard}>
            <span className={styles.verifiedPillLarge}>
              Public Verification Directory · No Sign-In Required
            </span>
            <div className={styles.heroTitleBlock}>
              <h1 className={styles.skillHeading}>Verify a {BRAND_NAME} Skill Badge</h1>
              <p className={styles.learnerLine}>
                Every verified skill badge carries a unique public URL, deterministic
                verification code, embeddable SVG, and inspectable evidence from completed
                tutor sessions and shipped proof projects.
              </p>
            </div>
            <div className={styles.actionsRow}>
              <a
                href={buildBadgeVerifyPath(DEMO_PRIMARY_BADGE_ID)}
                className="rm-btn rm-btn--primary rm-btn--sm"
              >
                Inspect Live Sample Badge
              </a>
              <a href="/u/demo" className="rm-btn rm-btn--secondary rm-btn--sm">
                View Live Demo Proof Page
              </a>
            </div>
          </div>

          <VerifiedBadgesStrip
            badges={demoBadges}
            heading="Public showcase badges"
            subtitle="Open any sample badge below to inspect its public verification record, verification code, LinkedIn certification link, and embeddable SVG."
            contained={false}
            siteUrl={siteUrl}
          />
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={`rm-container rm-container--narrow ${styles.footerInner}`}>
          <span>
            Verified publicly by <strong>{BRAND_NAME}</strong>
          </span>
          <Link href="/map" className="rm-btn rm-btn--secondary rm-btn--sm">
            Map your own career
          </Link>
        </div>
      </footer>
    </div>
  );
}
