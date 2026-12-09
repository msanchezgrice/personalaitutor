import React from "react";
import { BadgeCopyButton } from "@/components/badges/badge-copy-button";
import { DEFAULT_CANONICAL_URL } from "@/lib/site";
import {
  buildBadgeVerifyPath,
  buildBadgeVerifyUrl,
  buildLinkedInAddToProfileUrl,
  formatBadgeDate,
  type VerifiedSkillBadge,
} from "@/lib/badges/types";
import styles from "./badges.module.css";

export type VerifiedBadgesStripProps = {
  /** Verified badges to render. Renders nothing when empty unless `showEmptyState` is true. */
  badges: VerifiedSkillBadge[];
  /** Section heading (default: "Verified skill badges"). */
  heading?: string;
  /** Supporting line explaining public checkability. */
  subtitle?: string;
  /** Visual surface: `"remap"` for light ProofSitePage / dashboard, `"dark"` for legacy dark profile. */
  surface?: "remap" | "dark";
  /** Wrap inside `.rm-container.rm-container--narrow` for direct mounting in ProofSitePage. Defaults to true when surface === "remap". */
  contained?: boolean;
  /** Include per-badge "Add to LinkedIn" certification buttons (defaults to false so public profile pages stay clean). */
  showLinkedInAction?: boolean;
  /** Include per-badge "Copy link" buttons (useful in `/dashboard/proof`). */
  showCopyAction?: boolean;
  /** Canonical base URL used for LinkedIn & copy URLs. */
  siteUrl?: string;
  /** Show an empty-state callout instead of returning null when `badges` is empty. */
  showEmptyState?: boolean;
};

export function VerifiedBadgesStrip({
  badges,
  heading = "Verified skill badges",
  subtitle = "Every badge links to a public verification record backed by completed tutor sessions and shipped work — no sign-in required.",
  surface = "remap",
  contained,
  showLinkedInAction = false,
  showCopyAction = false,
  siteUrl = DEFAULT_CANONICAL_URL,
  showEmptyState = false,
}: VerifiedBadgesStripProps) {
  if (!badges.length && !showEmptyState) {
    return null;
  }

  const isDark = surface === "dark";
  const shouldContain = contained ?? !isDark;
  const headingId = "verified-badges-strip-heading";

  const content = (
    <>
      <div className={styles.stripHeader}>
        <div>
          <h2
            id={headingId}
            className={`${styles.stripHeading} ${isDark ? styles.darkHeading : ""}`.trim()}
          >
            {heading}
          </h2>
          {subtitle ? (
            <p className={`${styles.stripSubtitle} ${isDark ? styles.darkSubtitle : ""}`.trim()}>
              {subtitle}
            </p>
          ) : null}
        </div>
      </div>

      {badges.length === 0 ? (
        <div className={styles.stripEmpty} data-testid="verified-badges-empty">
          No publicly verified badges yet. Complete a guided tutor session checklist and
          ship a proof artifact to unlock a publicly checkable skill badge.
        </div>
      ) : (
        <div className={styles.stripGrid}>
          {badges.map((badge) => {
            const verifyPath = buildBadgeVerifyPath(badge.badgeId);
            const verifyUrl = buildBadgeVerifyUrl(badge.badgeId, siteUrl);
            const linkedInUrl =
              showLinkedInAction && !badge.isDemo
                ? buildLinkedInAddToProfileUrl(badge, siteUrl)
                : null;

            return (
              <article
                key={badge.badgeId}
                className={`${styles.stripCard} ${isDark ? styles.darkCard : ""}`.trim()}
                data-testid="verified-badge-item"
              >
                <div className={styles.stripCardTop}>
                  <span className={styles.statusPill}>
                    <span className={styles.statusDot} aria-hidden="true" />
                    {badge.isDemo ? "Verified Sample" : "Verified"}
                  </span>
                  <span className={styles.stripDate}>{formatBadgeDate(badge.issuedAt)}</span>
                </div>

                <a
                  href={verifyPath}
                  className={styles.stripSkillLink}
                  data-testid="verified-badge-link"
                >
                  {badge.skillName}
                </a>

                <p className={styles.stripMeta}>
                  {badge.targetRole} · {badge.evidence.evidenceCount} proof artifact
                  {badge.evidence.evidenceCount === 1 ? "" : "s"}
                </p>

                <div className={styles.stripCodeRow}>
                  <span className={styles.stripCode}>{badge.verificationCode}</span>
                  <a href={verifyPath} className={styles.stripVerifyLink}>
                    Verify badge →
                  </a>
                </div>

                {showCopyAction || linkedInUrl ? (
                  <div className={styles.stripActions}>
                    {showCopyAction ? (
                      <BadgeCopyButton
                        value={verifyUrl}
                        label="Copy link"
                        copiedLabel="Copied"
                        className="rm-btn rm-btn--secondary rm-btn--sm"
                      />
                    ) : null}
                    {linkedInUrl ? (
                      <a
                        href={linkedInUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rm-btn rm-btn--secondary rm-btn--sm"
                      >
                        Add to LinkedIn
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </>
  );

  if (shouldContain) {
    return (
      <section
        className={`rm-container rm-container--narrow ${styles.stripSection}`}
        aria-labelledby={headingId}
        data-testid="verified-badges-strip"
      >
        {content}
      </section>
    );
  }

  return (
    <section aria-labelledby={headingId} data-testid="verified-badges-strip">
      {content}
    </section>
  );
}
