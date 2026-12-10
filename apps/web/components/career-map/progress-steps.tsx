"use client";

import React from "react";
import { careerMapProgressPercent, careerMapProgressStepStates } from "./input-helpers";
import styles from "./career-map.module.css";

/** Staged 3-step visual narrative and percent progress shown during the ~20s map wait. */
export function CareerMapProgressSteps({ elapsed, redirecting = false }: { elapsed: number; redirecting?: boolean }) {
  const steps = careerMapProgressStepStates(elapsed, redirecting);
  const percent = careerMapProgressPercent(elapsed, redirecting);
  return (
    <div className={styles.progressStepsWrap}>
      <div className={styles.percentRow}>
        <div
          className={styles.percentBar}
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Career map progress"
        >
          <span className={styles.percentFill} style={{ width: `${percent}%` }} />
        </div>
        <span className={styles.percentValue} data-testid="career-map-progress-percent">
          {percent}%
        </span>
      </div>
      <ol className={styles.progressSteps} data-testid="career-map-progress-steps" aria-label="Map generation steps">
        {steps.map((step) => (
          <li
            key={step.label}
            className={`${styles.progressStep} ${
              step.state === "done"
                ? styles.progressStepDone
                : step.state === "active"
                  ? styles.progressStepActive
                  : styles.progressStepPending
            }`}
            data-step-state={step.state}
          >
            <span className={styles.progressStepDot} aria-hidden="true" />
            <span>{step.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
