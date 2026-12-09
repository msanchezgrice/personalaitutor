"use client";

import React, { useEffect, useMemo, useState } from "react";
import { VIGNETTE_DIFFICULTIES, type VignetteDifficulty } from "@/lib/vignettes/types";
import type { VignetteSummary } from "@/lib/vignettes/catalog";
import { readVignetteProgress, type VignetteProgress } from "./progress";
import styles from "./vignettes.module.css";

type Props = {
  vignettes: VignetteSummary[];
  industries: string[];
};

const ALL = "All";

export function VignetteLibrary({ vignettes, industries }: Props) {
  const [industry, setIndustry] = useState<string>(ALL);
  const [difficulty, setDifficulty] = useState<VignetteDifficulty | typeof ALL>(ALL);
  const [progress, setProgress] = useState<VignetteProgress>({});

  useEffect(() => {
    setProgress(readVignetteProgress());
  }, []);

  const visible = useMemo(
    () => vignettes.filter((item) => (industry === ALL || item.industry === industry) && (difficulty === ALL || item.difficulty === difficulty)),
    [vignettes, industry, difficulty],
  );
  const completed = vignettes.filter((item) => (progress[item.slug]?.attempts ?? 0) > 0).length;

  return (
    <div className={styles.library}>
      <div className={styles.filters} role="group" aria-label="Filter vignettes">
        <div className={styles.filterRow}>
          <span className={styles.filterLabel} id="vignette-industry-label">
            Industry
          </span>
          <div className={styles.chipRow} aria-labelledby="vignette-industry-label">
            {[ALL, ...industries].map((option) => (
              <button
                key={option}
                type="button"
                className={`${styles.filterChip} ${industry === option ? styles.filterChipActive : ""}`}
                aria-pressed={industry === option}
                onClick={() => setIndustry(option)}
                data-testid={`vignette-filter-industry-${option.toLowerCase().replace(/\s+/g, "-")}`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.filterRow}>
          <span className={styles.filterLabel} id="vignette-difficulty-label">
            Level
          </span>
          <div className={styles.chipRow} aria-labelledby="vignette-difficulty-label">
            {[ALL, ...VIGNETTE_DIFFICULTIES].map((option) => (
              <button
                key={option}
                type="button"
                className={`${styles.filterChip} ${difficulty === option ? styles.filterChipActive : ""}`}
                aria-pressed={difficulty === option}
                onClick={() => setDifficulty(option as VignetteDifficulty | typeof ALL)}
                data-testid={`vignette-filter-level-${option.toLowerCase()}`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>
        <p className="rm-small" aria-live="polite" data-testid="vignette-count">
          Showing {visible.length} of {vignettes.length}
          {completed > 0 ? ` · ${completed} tried on this device` : ""}
        </p>
      </div>

      {visible.length === 0 ? (
        <div className="rm-card">
          <p className="rm-p">No vignettes match both filters. Try another level or industry.</p>
        </div>
      ) : (
        <ul className={styles.cardGrid} data-testid="vignette-grid">
          {visible.map((item) => {
            const entry = progress[item.slug];
            return (
              <li key={item.slug} className={`rm-card ${styles.libraryCard}`} data-testid="vignette-card">
                <div className={styles.cardMeta}>
                  <span className="rm-chip">{item.industry}</span>
                  <span className={`${styles.levelTag} ${styles[`level${item.difficulty}`]}`}>{item.difficulty}</span>
                  <span className="rm-small">{item.minutes} min</span>
                </div>
                <h3 className="rm-h4">
                  <a href={`/vignettes/${item.slug}`} className={styles.cardLink}>
                    {item.title}
                  </a>
                </h3>
                <p className="rm-small">You play: {item.role}</p>
                <p className="rm-p">{item.summary}</p>
                <div className={styles.cardFooter}>
                  {entry && entry.attempts > 0 ? (
                    <span className={styles.bestScore} data-testid="vignette-best-score">
                      Best {entry.best}/100
                    </span>
                  ) : (
                    <span className="rm-small">{item.skills.join(" · ")}</span>
                  )}
                  <a href={`/vignettes/${item.slug}`} className="rm-btn rm-btn--secondary rm-btn--sm" aria-label={`Start ${item.title}`}>
                    {entry && entry.attempts > 0 ? "Try again" : "Start"}
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
