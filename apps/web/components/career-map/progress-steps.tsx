"use client";

import React from "react";
import { careerMapProgressStepStates } from "./input-helpers";
import styles from "./career-map.module.css";

/** Staged 3-step visual narrative shown during the ~23-second map generation wait. */
export function CareerMapProgressSteps({ elapsed, redirecting = false }: { elapsed: number; redirecting?: boolean }) {
  const steps = careerMapProgressStepStates(elapsed, redirecting);
  return (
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
  );
}
