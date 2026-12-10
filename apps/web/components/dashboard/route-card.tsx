import Link from "next/link";
import type { Route } from "next";
import { CAREER_MAP_FIT_LABELS } from "@aitutor/shared";
import { careerMapPrimaryTitle } from "@/components/career-map/role-titles";
import { RouteStrip } from "@/components/remap/translation-list";
import type { YourRouteCardData } from "@/components/dashboard/route-data";
import { pickNextProofStep } from "@/components/dashboard/route-pieces";
import styles from "@/components/dashboard/route-dashboard.module.css";

/**
 * "Your route" card on dashboard Home: old title -> new title, the next
 * unfinished Proof Studio step, and links to the map and Proof Studio. With no
 * map yet it prompts the learner to draw one at /map.
 *
 * Server component; the page loads `data` with `loadYourRouteCard` and hides
 * the card when that fails, like the other Home cards.
 */
export function YourRouteCard({ data }: { data: YourRouteCardData }) {
  return (
    <div className="rm" style={{ minHeight: 0, background: "transparent" }}>
      <section className={`rm-card ${styles.homeCard}`} data-dashboard-home-section="your-route" aria-labelledby="your-route-title">
        {data.map.status === "ok" ? <WithMap data={data} /> : <WithoutMap />}
      </section>
    </div>
  );
}

function WithoutMap() {
  return (
    <div className={styles.section}>
      <p id="your-route-title" className="rm-kicker">
        Your route
      </p>
      <h2 className="rm-h3">Find the AI-era job title your experience already fits</h2>
      <p className="rm-p">
        Paste your résumé or describe your last job. We map it to one new title, show which of your skills carry over, and plan the proof you build here.
      </p>
      <div className={styles.actions}>
        <a
          href="/map"
          className="rm-btn rm-btn--primary rm-btn--sm"
          data-testid="your-route-draw-map"
          data-analytics-event="dashboard_home_cta_clicked"
          data-analytics-cta="draw_career_map"
          data-analytics-location="your_route_card"
          data-analytics-destination="/map"
        >
          Draw your career map
        </a>
      </div>
    </div>
  );
}

function WithMap({ data }: { data: YourRouteCardData }) {
  if (data.map.status !== "ok") return null;
  const { map } = data.map.value;
  // The posted title; old maps with retired ids resolve too. Never a raw id.
  const newTitle = careerMapPrimaryTitle(map);
  const next = data.statuses ? pickNextProofStep(data.statuses) : { kind: "unknown" as const };

  return (
    <div className={styles.homeGrid}>
      <div className={styles.section}>
        <p id="your-route-title" className="rm-kicker">
          Your route
        </p>
        {newTitle ? <RouteStrip fromTitle={map.person.previousTitle} toTitle={newTitle} /> : null}
        <div className={styles.chips}>
          <span className="rm-chip rm-chip--green">{CAREER_MAP_FIT_LABELS[map.primary.fit]}</span>
        </div>
        <div className={styles.actions}>
          <Link href="/dashboard/map" prefetch={false} data-testid="your-route-open-map">
            Open your career map
          </Link>
          <Link href="/dashboard/proof" prefetch={false} data-testid="your-route-open-proof">
            Open Proof Studio
          </Link>
        </div>
      </div>
      <div className={styles.section} data-testid="your-route-next">
        {next.kind === "step" ? (
          <>
            <p className="rm-kicker rm-kicker--muted">
              Next step · {next.piece.step} of 3
            </p>
            <h3 className="rm-h4">{next.piece.nextLabel}</h3>
            {next.status.summary ? <p className="rm-p">{next.status.summary}</p> : null}
            <div>
              <Link
                href={next.piece.href as Route}
                prefetch={false}
                className="rm-btn rm-btn--primary rm-btn--sm"
                data-analytics-event="dashboard_home_cta_clicked"
                data-analytics-cta={`proof_next_${next.piece.key}`}
                data-analytics-location="your_route_card"
                data-analytics-destination={next.piece.href}
              >
                {next.status.state === "empty" ? next.piece.startLabel : next.piece.openLabel}
              </Link>
            </div>
          </>
        ) : next.kind === "done" ? (
          <>
            <p className="rm-kicker rm-kicker--muted">All three pieces are live</p>
            <h3 className="rm-h4">Your site, voice model and build log are public.</h3>
            <p className="rm-p">Keep the build log moving: one short post each time you ship something.</p>
            <div>
              <Link href="/dashboard/proof/log" prefetch={false} className="rm-btn rm-btn--secondary rm-btn--sm">
                Write a new post
              </Link>
            </div>
          </>
        ) : (
          <>
            <p className="rm-kicker rm-kicker--muted">Next step</p>
            <h3 className="rm-h4">Build your proof in Proof Studio</h3>
            <p className="rm-p">A public site, a voice model tuned on your writing and a build log.</p>
            <div>
              <Link href="/dashboard/proof" prefetch={false} className="rm-btn rm-btn--primary rm-btn--sm">
                Open Proof Studio
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
