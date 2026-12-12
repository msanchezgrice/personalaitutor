import React from "react";
import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { notFound } from "next/navigation";
import { runtimeFindUserByHandle, runtimeGetTalentByHandle } from "@/lib/runtime";
import { BRAND_NAME } from "@/lib/site";
import styles from "../../employers.module.css";

/** The candidate's public proof page, when they have a published one. */
async function publicProfileHref(handle: string): Promise<string | null> {
  const profile = await runtimeFindUserByHandle(handle).catch(() => null);
  return profile?.published ? `/u/${profile.handle}` : null;
}

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const { handle } = await params;
  const candidate = await runtimeGetTalentByHandle(handle);
  if (!candidate) {
    return { title: `Candidate not found | ${BRAND_NAME}`, robots: { index: false, follow: false } };
  }
  const profileHref = await publicProfileHref(handle);
  return {
    title: `${candidate.name}, ${candidate.role} | Talent | ${BRAND_NAME}`,
    description: `${candidate.name}'s AI skills, tools and proof signals on ${BRAND_NAME}.`,
    alternates: { canonical: `/employers/talent/${candidate.handle}` },
    // Only candidates with a public proof page are indexable.
    robots: profileHref ? undefined : { index: false, follow: true },
  };
}

function statusLabel(value: string) {
  switch (value) {
    case "verified":
      return "Verified";
    case "built":
      return "Built";
    case "in_progress":
      return "In progress";
    default:
      return "Not started";
  }
}

function statusTone(value: string) {
  return value === "verified" || value === "built" ? `${styles.badge} ${styles.badgeGreen}` : styles.badge;
}

export default async function TalentDetailPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const candidate = await runtimeGetTalentByHandle(handle);

  if (!candidate) {
    notFound();
  }
  const profileHref = await publicProfileHref(handle);

  return (
    <div className="rm">
      <RemapSiteHeader />
      <main id="main" className={`rm-container ${styles.page}`} style={{ maxWidth: 1040 }}>
        <p style={{ margin: "0 0 16px" }}>
          <a href="/employers/talent" className={styles.back}>
            <span aria-hidden>←</span> Back to the talent pool
          </a>
        </p>

        <section className="rm-card" aria-labelledby="talent-name">
          <div className={styles.detailHead}>
            <div className={styles.person}>
              <img src={candidate.avatarUrl || "/assets/avatar.png"} alt="" className={`${styles.avatar} ${styles.avatarLg}`} />
              <div>
                <p className="rm-kicker rm-kicker--muted">{!profileHref && /^candidate-\d+$/.test(candidate.handle) ? "Example candidate" : "Talent detail"}</p>
                <h1 id="talent-name" className="rm-h2">{candidate.name}</h1>
                <p className={styles.role}>{candidate.role}</p>
                <p className={styles.muted}>{candidate.careerType}</p>
              </div>
            </div>
            <div className={styles.detailActions}>
              <span className={statusTone(candidate.status)}>{statusLabel(candidate.status)}</span>
              {profileHref ? (
                <a href={profileHref} data-testid="talent-public-profile-link" className="rm-btn rm-btn--primary rm-btn--sm">
                  View public proof page
                </a>
              ) : null}
            </div>
          </div>

          <div className={styles.facts}>
            <div className={styles.fact}>
              <span className={styles.label}>Evidence score</span>
              <span className={styles.factValue}>{candidate.evidenceScore}%</span>
            </div>
            <div className={styles.fact}>
              <span className={styles.label}>Top skills</span>
              <span className={styles.tags}>
                {candidate.topSkills.map((entry) => (
                  <span key={entry} className={styles.tag}>{entry}</span>
                ))}
              </span>
            </div>
            <div className={styles.fact}>
              <span className={styles.label}>Top tools</span>
              <span className="rm-p">{candidate.topTools.join(" · ")}</span>
            </div>
          </div>

          <div className={`${styles.fact} ${styles.why}`}>
            <span className={styles.label}>Why this candidate stands out</span>
            <p className="rm-p">
              This profile shows visible AI work in {candidate.topSkills[0] || "applied AI"} and a working stack that includes {candidate.topTools[0] || BRAND_NAME}. Use the talent pool to compare proof signals, then reach out once the role and evidence line up.
            </p>
            {profileHref ? (
              <p className="rm-p">
                Their projects, build log and outputs are on their <a href={profileHref}>public proof page</a>.
              </p>
            ) : null}
          </div>
        </section>
      </main>
      <RemapSiteFooter />
    </div>
  );
}
