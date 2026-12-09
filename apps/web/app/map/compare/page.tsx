import React from "react";
import type { Metadata } from "next";
import { CAREER_MAP_FIT_LABELS, compareCareerMaps, type CareerMapFit } from "@aitutor/shared";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { CopyTextButton } from "@/components/career-map/career-map-actions";
import { getAuthSeed } from "@/lib/auth";
import { findCareerMapByToken } from "@/lib/career-map/store";
import { BRAND_NAME } from "@/lib/site";
import styles from "@/components/career-map/career-map.module.css";

export const dynamic = "force-dynamic";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{8,200}$/;

export const metadata: Metadata = {
  title: `Compare Two Résumé Versions | ${BRAND_NAME}`,
  robots: { index: false, follow: false },
};

function firstParam(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export default async function CareerMapComparePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, seed] = await Promise.all([searchParams, getAuthSeed().catch(() => null)]);
  const signedIn = Boolean(seed?.userId);
  const rawA = firstParam(params.a)?.trim() ?? "";
  const rawB = firstParam(params.b)?.trim() ?? "";

  const validA = TOKEN_PATTERN.test(rawA);
  const validB = TOKEN_PATTERN.test(rawB);
  const [recordA, recordB] = await Promise.all([
    validA ? findCareerMapByToken(rawA).catch(() => null) : Promise.resolve(null),
    validB ? findCareerMapByToken(rawB).catch(() => null) : Promise.resolve(null),
  ]);

  if (!recordA?.map || !recordB?.map) {
    return (
      <div className={`rm ${styles.pageRoot}`}>
        <RemapSiteHeader signedIn={signedIn} hidePrimaryAction />
        <main className={`rm-container ${styles.wrap} ${styles.statusSection}`}>
          <div className={styles.statusCard}>
            <p className={styles.kicker}>Compare résumé versions</p>
            <h1 className={`rm-h1 ${styles.inputH1}`}>We need two completed maps to compare</h1>
            <p className={styles.lede}>
              Run a second version of your résumé against your existing Career Map to see which framing gets stronger role matches.
            </p>
            <div className={styles.statusActions}>
              <a href="/map" className="rm-btn rm-btn--primary">
                Remap my résumé
              </a>
            </div>
          </div>
        </main>
        <RemapSiteFooter />
      </div>
    );
  }

  const comparison = compareCareerMaps(
    { token: recordA.token, inputText: recordA.inputText, map: recordA.map },
    { token: recordB.token, inputText: recordB.inputText, map: recordB.map },
  );

  return (
    <div className={`rm ${styles.pageRoot} ${styles.narrowFooter}`} data-testid="career-map-compare-page">
      <RemapSiteHeader signedIn={signedIn} hidePrimaryAction />
      <main className={`rm-container ${styles.wrap} ${styles.sectionStack}`} style={{ paddingTop: "clamp(32px, 5vw, 56px)" }}>
        <div>
          <p className={styles.kicker}>
            A/B framing comparison · {Math.round(comparison.overlapScore * 100)}% overlap
          </p>
          <h1 className={`rm-h1 ${styles.inputH1}`} style={{ marginTop: 8 }}>
            Which framing lands stronger?
          </h1>
          <p className={styles.lede} style={{ marginTop: 12 }}>
            {comparison.roleVerdict}
          </p>
          <p className="rm-small" style={{ marginTop: 8 }} data-testid="career-map-compare-caveat">
            {comparison.scoreCaveat}
          </p>
        </div>

        <section className={styles.roleCards} aria-label="Side-by-side summary">
          <article className={styles.roleCard} data-testid="compare-summary-a">
            <div className={styles.roleCardHead}>
              <div>
                <span className={styles.fieldLabel}>Version A</span>
                <h2 className={styles.h3}>{comparison.summaryA.topTitle}</h2>
                <p className="rm-small">
                  {CAREER_MAP_FIT_LABELS[comparison.summaryA.fit as CareerMapFit] ?? comparison.summaryA.fit} · Role match coverage:{" "}
                  <strong>{comparison.summaryA.coveragePct}%</strong> ({comparison.summaryA.evidenceCount} backed quotes)
                </p>
              </div>
              <a href={`/map/${encodeURIComponent(recordA.token)}`} className="rm-btn rm-btn--secondary rm-btn--sm">
                Open Version A
              </a>
            </div>
            <p className="rm-p">
              <strong>Strongest line:</strong> &ldquo;{comparison.summaryA.strongestLine}&rdquo;
            </p>
            <p className="rm-small">
              <strong>Top gap:</strong> {comparison.summaryA.whatsMissing}
            </p>
          </article>

          <article className={styles.roleCard} data-testid="compare-summary-b">
            <div className={styles.roleCardHead}>
              <div>
                <span className={styles.fieldLabelNew}>Version B</span>
                <h2 className={styles.h3}>{comparison.summaryB.topTitle}</h2>
                <p className="rm-small">
                  {CAREER_MAP_FIT_LABELS[comparison.summaryB.fit as CareerMapFit] ?? comparison.summaryB.fit} · Role match coverage:{" "}
                  <strong>{comparison.summaryB.coveragePct}%</strong> ({comparison.summaryB.evidenceCount} backed quotes)
                </p>
              </div>
              <a href={`/map/${encodeURIComponent(recordB.token)}`} className="rm-btn rm-btn--secondary rm-btn--sm">
                Open Version B
              </a>
            </div>
            <p className="rm-p">
              <strong>Strongest line:</strong> &ldquo;{comparison.summaryB.strongestLine}&rdquo;
            </p>
            <p className="rm-small">
              <strong>Top gap:</strong> {comparison.summaryB.whatsMissing}
            </p>
          </article>
        </section>

        {comparison.disagreements.length ? (
          <section className={styles.honestCallout} aria-label="Conflicts to reconcile" data-testid="compare-disagreements">
            <strong>Facts that disagree between A and B:</strong>
            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
              {comparison.disagreements.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className={styles.sectionStack} style={{ paddingBottom: 16 }} aria-labelledby="compare-merged-bullets">
          <h2 id="compare-merged-bullets" className={styles.h2}>
            Best-of combined résumé lines
          </h2>
          <p className={styles.intro}>
            The strongest phrasing for each experience across Version A and Version B, ready to keep or combine without fabricating metrics.
          </p>
          <ul className={styles.searchList} data-testid="compare-merged-list">
            {comparison.bestOfMerge.map((item, idx) => (
              <li key={`${item.source}-${idx}`} className={styles.searchStringRow}>
                <span>
                  <strong style={{ marginRight: 8 }}>From {item.source}:</strong>
                  {item.text}
                </span>
                <CopyTextButton value={item.text} label="Copy line" />
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.sectionStack} aria-labelledby="compare-alignment">
          <h2 id="compare-alignment" className={styles.h2}>
            Line-by-line comparison
          </h2>
          <div className={styles.rewriteGrid}>
            {comparison.alignedFacts.map((row, idx) => (
              <article key={idx} className={styles.rewriteCard}>
                <div className={styles.rewriteCol}>
                  <span className={styles.fieldLabel}>
                    Version A {row.strongerVersion === "A" ? "· stronger" : ""}
                  </span>
                  <p className="rm-p">{row.textA ?? "—"}</p>
                </div>
                <div className={styles.rewriteCol}>
                  <span className={styles.fieldLabelNew}>
                    Version B {row.strongerVersion === "B" ? "· stronger" : ""}
                  </span>
                  <p className="rm-p">{row.textB ?? "—"}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>
      <RemapSiteFooter />
    </div>
  );
}
