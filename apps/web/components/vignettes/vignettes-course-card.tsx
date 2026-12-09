import React from "react";
import { VIGNETTES } from "@/lib/vignettes/catalog";
import styles from "./vignettes.module.css";

/** "Interactive Vignettes" entry card on /dashboard/course. Server component, no client JS. */
export function VignettesCourseCard({ afterCourseOverview = true }: { afterCourseOverview?: boolean }) {
  const industries = Array.from(new Set(VIGNETTES.map((item) => item.industry)));
  return (
    <div className={afterCourseOverview ? styles.courseCardWrap : styles.courseCardWrapPlain}>
      <section className={`rm-card ${styles.courseCard}`} aria-labelledby="course-vignettes-title" data-testid="course-vignettes-card">
        <div style={{ flex: "1 1 420px", minWidth: 0 }}>
          <p className="rm-kicker">Practice · interactive vignettes</p>
          <h2 id="course-vignettes-title" className="rm-h4" style={{ marginTop: 6 }}>
            Catch what the AI got wrong
          </h2>
          <p className="rm-p" style={{ marginTop: 6 }}>
            {VIGNETTES.length} short work scenarios ({industries.join(", ")}). Find the flaws in an AI draft, write the fix and get a
            4-part rubric score in seconds.
          </p>
        </div>
        <a className="rm-btn rm-btn--primary" href="/vignettes" data-testid="course-vignettes-link">
          Open vignettes
        </a>
      </section>
    </div>
  );
}
