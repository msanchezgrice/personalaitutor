"use client";

import React, { useId, type CSSProperties } from "react";
import {
  SITE_ACCENTS,
  SITE_STYLES,
  siteStylePalette,
  siteStyleVars,
  type SiteAccent,
  type SiteStyle,
} from "@/lib/proof/site-style";
import styles from "./site-style-picker.module.css";

/**
 * Style and accent picker for the learner's public page, used by the site
 * editor and the Website Builder. Six tiles, each drawn in its own style with
 * the person's name, then six accent swatches. Both are native radio groups,
 * so arrow keys move the choice and every target is at least 44px.
 */
export function SiteStylePicker({
  name,
  title,
  style,
  accent,
  onChange,
  disabled = false,
}: {
  name: string;
  title: string;
  style: SiteStyle;
  accent: SiteAccent;
  onChange: (next: { style: SiteStyle; accent: SiteAccent }) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const shownName = name.trim() || "Your name";
  const shownTitle = title.trim() || "Your title";
  return (
    <div className={styles.picker} data-testid="site-style-picker">
      <fieldset className={styles.group} disabled={disabled}>
        <legend className={styles.legend}>Page style</legend>
        <div className={styles.tiles}>
          {SITE_STYLES.map((entry) => {
            const palette = siteStylePalette(entry.id, accent);
            return (
              <label key={entry.id} className={styles.tile} data-testid={`site-style-${entry.id}`} data-selected={style === entry.id ? "true" : "false"}>
                <input
                  type="radio"
                  className={styles.input}
                  name={`${id}-style`}
                  value={entry.id}
                  checked={style === entry.id}
                  onChange={() => onChange({ style: entry.id, accent })}
                />
                <span
                  className={styles.sample}
                  data-site-style={entry.id}
                  style={siteStyleVars(entry.id, accent) as CSSProperties}
                  aria-hidden="true"
                >
                  <span className={styles.sampleBand} style={entry.id === "signal" ? { background: palette.bandBg, color: palette.bandInk } : undefined}>
                    <span className={styles.sampleName}>{shownName}</span>
                    <span className={styles.sampleTitle} style={entry.id === "signal" ? { color: palette.bandInk } : undefined}>
                      {shownTitle}
                    </span>
                  </span>
                  <span className={styles.sampleRule} />
                  <span className={styles.sampleButton} />
                </span>
                <span className={styles.tileLabel}>{entry.label}</span>
                <span className={styles.tileDesc}>{entry.description}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <fieldset className={styles.group} disabled={disabled}>
        <legend className={styles.legend}>Accent colour</legend>
        <p className={styles.hint}>Used for links, the main button and the Signal band.</p>
        <div className={styles.swatches}>
          {SITE_ACCENTS.map((entry) => {
            const color = siteStylePalette(style, entry.id).accent;
            return (
              <label key={entry.id} className={styles.swatch} data-testid={`site-accent-${entry.id}`} data-selected={accent === entry.id ? "true" : "false"}>
                <input
                  type="radio"
                  className={styles.input}
                  name={`${id}-accent`}
                  value={entry.id}
                  checked={accent === entry.id}
                  onChange={() => onChange({ style, accent: entry.id })}
                />
                <span className={styles.dot} style={{ background: color }} aria-hidden="true" />
                <span>{entry.label}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
