import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCareerPath } from "@aitutor/shared";
import { AssessmentReportTracking } from "@/components/assessment-report-tracking";
import {
  findAnonymousAssessmentByToken,
  getLatestAssessmentReport,
  listAssessmentReports,
} from "@/lib/anonymous-assessment";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import styles from "@/components/assessment.module.css";
import { BRAND_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: `${BRAND_NAME} | Your AI-Readiness Report`,
  description: "Your personalized AI skill-gap report and 0-100 AI-readiness score.",
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = "force-dynamic";

const impactStyles: Record<string, { label: string; className: string }> = {
  high: { label: "High impact", className: `${styles.impact} ${styles.impactHigh}` },
  medium: { label: "Medium impact", className: `${styles.impact} ${styles.impactMedium}` },
  low: { label: "Low impact", className: `${styles.impact} ${styles.impactLow}` },
};

// Text colours pass AA on white; the ring uses the lighter fill colour.
function scoreBand(score: number) {
  if (score >= 70) return { label: "AI-ready", color: "#2245e8", fill: "#2245e8" };
  if (score >= 45) return { label: "Building", color: "#b45309", fill: "#f59e0b" };
  return { label: "At risk", color: "#b91c1c", fill: "#ef4444" };
}

export default async function AssessmentReportPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const assessment = await findAnonymousAssessmentByToken(decodeURIComponent(token));
  if (!assessment) notFound();

  const latest = await getLatestAssessmentReport(assessment.id);
  if (!latest) notFound();

  const history = await listAssessmentReports(assessment.id);
  const report = latest.report;
  const score = latest.readinessScore;
  const band = scoreBand(score);
  const recommendedPath = getCareerPath(report.recommendedPath.careerPathId);

  return (
    <div className="rm">
      <AssessmentReportTracking
        anonymousAssessmentId={assessment.id}
        score={score}
        careerPathId={report.recommendedPath.careerPathId}
        emailCaptured={Boolean(assessment.emailCapturedAt)}
      />
      <RemapSiteHeader />

      <main id="main" className={`rm-container ${styles.page}`}>
        <div className={`${styles.wide} ${styles.stack}`}>
          <p className="rm-kicker" style={{ textAlign: "center" }}>AI-readiness report</p>

          <section className="rm-card rm-card--raised" aria-labelledby="report-headline">
            <div className={styles.scoreHero}>
              <div
                className={`${styles.ring} ${styles.ringLg}`}
                style={{ background: `conic-gradient(${band.fill} ${score * 3.6}deg, var(--rm-hairline) 0deg)` }}
              >
                <div className={styles.ringInner}>
                  <span className={styles.ringScore} style={{ color: band.color }}>{score}</span>
                  <span className={styles.ringLabel}>out of 100</span>
                </div>
              </div>
              <div>
                <span className={styles.band} style={{ borderColor: band.fill, color: band.color }}>
                  {band.label}
                </span>
                <h1 id="report-headline" className="rm-h3" style={{ marginBottom: 10 }}>{report.headline}</h1>
                <p className="rm-p">{report.summary}</p>
                {assessment.careerCategoryLabel || assessment.jobTitle ? (
                  <p className="rm-small" style={{ marginTop: 10 }}>
                    Scored for: {assessment.jobTitle || assessment.careerCategoryLabel}
                    {assessment.yearsExperience ? ` · ${assessment.yearsExperience} yrs` : ""}
                  </p>
                ) : null}
              </div>
            </div>

            {history.length > 1 ? (
              <div className={styles.history}>
                <span className="rm-small" style={{ marginRight: 4 }}>Score history</span>
                {history.map((entry, index) => (
                  <span key={entry.id} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    {index > 0 ? <span aria-hidden>→</span> : null}
                    <span className={styles.historyScore}>{entry.readinessScore}</span>
                  </span>
                ))}
              </div>
            ) : null}
          </section>

          <div className={styles.grid2}>
            <section className="rm-card" aria-labelledby="report-strengths">
              <h2 id="report-strengths" className="rm-h4" style={{ marginBottom: 14 }}>Your strengths</h2>
              <ul className={styles.items}>
                {report.strengths.map((strength) => (
                  <li key={strength.title}>
                    <p className={styles.itemTitle}>{strength.title}</p>
                    <p className="rm-p">{strength.detail}</p>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rm-card" aria-labelledby="report-gaps">
              <h2 id="report-gaps" className="rm-h4" style={{ marginBottom: 14 }}>Gaps, ranked by market impact</h2>
              <ul className={styles.items}>
                {report.gaps.map((gap, index) => {
                  const impact = impactStyles[gap.marketImpact] ?? impactStyles.medium;
                  return (
                    <li key={gap.title}>
                      <div className={styles.itemRow}>
                        <p className={styles.itemTitle}>
                          {index + 1}. {gap.title}
                        </p>
                        <span className={impact.className}>{impact.label}</span>
                      </div>
                      <p className="rm-p">{gap.whyItMatters}</p>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>

          {recommendedPath ? (
            <section className="rm-card" aria-labelledby="report-path" style={{ background: "var(--rm-green-wash)", borderColor: "var(--rm-green-tint)" }}>
              <p className="rm-kicker">Recommended path</p>
              <h2 id="report-path" className="rm-h3" style={{ margin: "6px 0 8px" }}>{recommendedPath.name}</h2>
              <p className="rm-p" style={{ marginBottom: 14 }}>{report.recommendedPath.reason}</p>
              <div className={styles.tags}>
                {recommendedPath.modules.map((module) => (
                  <span key={module} className="rm-chip">{module}</span>
                ))}
              </div>
            </section>
          ) : null}

          <section className="rm-card" aria-labelledby="report-plan">
            <h2 id="report-plan" className="rm-h3" style={{ marginBottom: 16 }}>Your 30-day plan</h2>
            <div className={styles.grid2}>
              {report.thirtyDayPlan.map((week) => (
                <div key={week.week} className={styles.week}>
                  <p className="rm-kicker">Week {week.week}</p>
                  <p className={styles.itemTitle}>{week.focus}</p>
                  <ul className={styles.bullets}>
                    {week.actions.map((action) => (
                      <li key={action}>{action}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          <section className={styles.center} style={{ paddingBlock: 16 }}>
            <h2 className="rm-h3">This score can move.</h2>
            <p className="rm-p" style={{ maxWidth: "32em" }}>
              Check a short AI draft against the facts. Fix the mistake and keep a brief in about 90 seconds.
            </p>
            <a href="/workspace?from=assessment" className="rm-btn rm-btn--primary rm-btn--lg">Start a free project →</a>
            <a href="/sign-up?redirect_url=/dashboard/&from=assessment" className="rm-btn rm-btn--secondary rm-btn--lg">
              Save my score with a free account
            </a>
            <p className="rm-small">
              Report generated {new Date(latest.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })} · {BRAND_NAME}
            </p>
          </section>
        </div>
      </main>
      <RemapSiteFooter />
    </div>
  );
}
