import React from "react";
import { BadgeCopyButton } from "@/components/badges/badge-copy-button";
import {
  buildBadgeJsonPath,
  buildBadgeSvgPath,
  buildBadgeSvgUrl,
  buildBadgeVerifyUrl,
  buildLinkedInAddToProfileUrl,
  formatBadgeDate,
  type VerifiedSkillBadge,
} from "@/lib/badges/types";
import styles from "./badges.module.css";

function VerifiedShieldIcon() {
  return (
    <svg
      className={styles.shieldIcon}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M12 2.5L19.5 5.6V11.3C19.5 16.2 16.3 20.5 12 21.8C7.7 20.5 4.5 16.2 4.5 11.3V5.6L12 2.5Z"
        fill="#047857"
      />
      <path
        d="M8.6 12.2L10.9 14.5L15.6 9.6"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function VerifiedBadgeCard({
  badge,
  siteUrl,
}: {
  badge: VerifiedSkillBadge;
  siteUrl: string;
}) {
  const verifyUrl = buildBadgeVerifyUrl(badge.badgeId, siteUrl);
  const svgPath = buildBadgeSvgPath(badge.badgeId);
  const svgUrl = buildBadgeSvgUrl(badge.badgeId, siteUrl);
  const jsonPath = buildBadgeJsonPath(badge.badgeId);
  const linkedInUrl = badge.isDemo
    ? null
    : buildLinkedInAddToProfileUrl(badge, siteUrl);
  const formattedIssueDate = formatBadgeDate(badge.issuedAt);
  const markdownEmbed = `[![${badge.skillName} — ${badge.isDemo ? "Sample Verified Badge" : badge.statusLabel}](${svgUrl})](${verifyUrl})`;

  return (
    <div className={styles.verifyMain} data-testid="verified-badge-card">
      <section className={styles.heroCard} aria-labelledby="badge-skill-heading">
        <div className={styles.heroTopRow}>
          <span
            className={styles.verifiedPillLarge}
            data-testid="badge-verification-status"
          >
            <VerifiedShieldIcon />
            {badge.isDemo
              ? `Showcase Sample · ${badge.statusLabel}`
              : badge.statusLabel}
          </span>
          <span className={styles.codeBadge} data-testid="badge-verification-code">
            Code: {badge.verificationCode}
          </span>
        </div>

        <div className={styles.heroTitleBlock}>
          <h1 id="badge-skill-heading" className={styles.skillHeading}>
            {badge.skillName}
          </h1>
          <p className={styles.learnerLine}>
            {badge.isDemo ? "Sample showcase profile:" : "Earned by"}{" "}
            <a
              href={badge.profilePath}
              className={styles.learnerLink}
              data-testid="badge-learner-profile-link"
            >
              {badge.learnerName}
            </a>{" "}
            <span className={styles.handleTag}>@{badge.learnerHandle}</span>
          </p>
        </div>

        <dl className={styles.metaGrid} aria-label="Credential metadata">
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>Target AI-Era Role</dt>
            <dd className={styles.metaValue} data-testid="badge-target-role">
              {badge.targetRole}
            </dd>
          </div>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>Verification Status</dt>
            <dd className={styles.metaValue}>
              {badge.isDemo
                ? `Public Showcase Sample (${badge.issuerName})`
                : badge.statusLabel}
            </dd>
          </div>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>
              {badge.isDemo ? "Sample Date" : "Issue Date"}
            </dt>
            <dd className={styles.metaValue} data-testid="badge-issue-date">
              <time dateTime={badge.issuedAt}>{formattedIssueDate}</time>
            </dd>
          </div>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>Verification Code</dt>
            <dd className={`${styles.metaValue} ${styles.metaValueMono}`}>
              {badge.verificationCode}
            </dd>
          </div>
        </dl>

        <div className={styles.actionsRow}>
          <BadgeCopyButton
            value={verifyUrl}
            label="Copy Verification Link"
            copiedLabel="Verification Link Copied"
            className="rm-btn rm-btn--primary rm-btn--sm"
            testId="copy-verification-link"
          />
          {linkedInUrl ? (
            <a
              href={linkedInUrl}
              target="_blank"
              rel="noreferrer"
              className={`rm-btn rm-btn--sm ${styles.linkedinBtn}`}
              data-testid="add-to-linkedin-link"
            >
              Add to LinkedIn
            </a>
          ) : (
            <button
              type="button"
              disabled
              aria-disabled="true"
              title="Sample showcase badge — earn your own verified skill badge to add it to LinkedIn"
              className="rm-btn rm-btn--secondary rm-btn--sm"
              data-testid="add-to-linkedin-disabled"
            >
              Add to LinkedIn (Earned Badges Only)
            </button>
          )}
          <a
            href={`${svgPath}?download=1`}
            download={`verified-badge-${badge.badgeId}.svg`}
            className="rm-btn rm-btn--secondary rm-btn--sm"
            data-testid="download-badge-svg"
          >
            Download SVG Badge
          </a>
          <a
            href={badge.profilePath}
            className="rm-btn rm-btn--secondary rm-btn--sm"
            data-testid="view-proof-page-cta"
          >
            Inspect Live Proof Page
          </a>
        </div>

        <div className={styles.verifyUrlBox}>
          <div>
            <div className={styles.verifyUrlLabel}>Public Verification URL</div>
            <div className={styles.verifyUrlText}>{verifyUrl}</div>
          </div>
          <BadgeCopyButton
            value={badge.verificationCode}
            label="Copy Code"
            copiedLabel="Code Copied"
            className="rm-btn rm-btn--secondary rm-btn--sm"
            testId="copy-verification-code"
          />
        </div>
      </section>

      <div className={styles.twoCol}>
        <section
          className={styles.panelCard}
          aria-labelledby="badge-evidence-heading"
          data-testid="badge-evidence-section"
        >
          <h2 id="badge-evidence-heading" className={styles.panelTitle}>
            Verified Evidence Summary
          </h2>
          <p className={styles.evidenceSummary}>{badge.evidence.summary}</p>

          {badge.evidence.completedModules.length > 0 ? (
            <div>
              <h3 className={styles.subLabel}>
                {badge.isDemo
                  ? "Sample Completed Tutor Modules"
                  : "Completed Tutor Modules on Profile"}
              </h3>
              <ul className={styles.pillList}>
                {badge.evidence.completedModules.map((mod) => (
                  <li key={mod} className={styles.pillItem}>
                    <span className={styles.statusDot} aria-hidden="true" />
                    {mod}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {badge.evidence.linkedProject ? (
            <div>
              <h3 className={styles.subLabel}>Linked Profile Proof Project</h3>
              <a
                href={badge.evidence.linkedProject.href}
                className={styles.projectLinkCard}
                data-testid="badge-linked-project"
              >
                <span className={styles.projectLinkTitle}>
                  {badge.evidence.linkedProject.title}
                </span>
                <span className={styles.projectLinkMeta}>
                  {badge.evidence.linkedProject.artifactCount} inspectable proof artifact
                  {badge.evidence.linkedProject.artifactCount === 1 ? "" : "s"} · Open on{" "}
                  @{badge.learnerHandle}&apos;s proof page →
                </span>
              </a>
            </div>
          ) : null}

          {badge.evidence.artifactLabels.length > 0 ? (
            <div>
              <h3 className={styles.subLabel}>Linked Profile Proof Artifacts</h3>
              <ul className={styles.pillList}>
                {badge.evidence.artifactLabels.map((label) => (
                  <li key={label} className={styles.pillItem}>
                    {label}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <p className={styles.standardNote}>
            <strong>How verification works:</strong> A {badge.issuerName} Verified Skill
            Badge is issued only when a learner has completed guided tutor-session
            checkpoints <em>and</em> shipped real, inspectable proof work on their
            profile. Completed modules and linked proof artifacts shown above reflect the
            learner&apos;s verified public proof record; self-reported resume claims never
            generate a badge.
          </p>
        </section>

        <section
          className={styles.panelCard}
          aria-labelledby="badge-embed-heading"
          data-testid="badge-embed-section"
        >
          <h2 id="badge-embed-heading" className={styles.panelTitle}>
            Embeddable Badge &amp; Machine Verification
          </h2>
          <p className={styles.evidenceSummary}>
            Hiring managers and ATS reviewers can verify this credential directly via the
            live SVG badge or public JSON verification record below.
          </p>

          <div className={styles.svgPreviewFrame}>
            <img
              src={svgPath}
              alt={
                badge.isDemo
                  ? `Sample verified badge preview for ${badge.skillName} (${badge.issuerName})`
                  : `${badge.skillName} — ${badge.statusLabel} badge for ${badge.learnerName}`
              }
              width={560}
              height={204}
              className={styles.svgPreviewImg}
              data-testid="badge-svg-preview"
            />
          </div>

          <div>
            <h3 className={styles.subLabel}>Markdown Embed (GitHub / Portfolio)</h3>
            <pre className={styles.codeBlock}>{markdownEmbed}</pre>
          </div>

          <div className={styles.actionsRow}>
            <BadgeCopyButton
              value={markdownEmbed}
              label="Copy Markdown Embed"
              copiedLabel="Markdown Copied"
              className="rm-btn rm-btn--secondary rm-btn--sm"
              testId="copy-markdown-embed"
            />
            <a
              href={jsonPath}
              target="_blank"
              rel="noreferrer"
              className="rm-btn rm-btn--secondary rm-btn--sm"
              data-testid="badge-json-api-link"
            >
              Inspect JSON Record
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
