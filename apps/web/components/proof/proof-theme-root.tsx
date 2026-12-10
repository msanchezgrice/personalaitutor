"use client";

import React, { useState, type CSSProperties, type ReactNode } from "react";
import { SITE_STYLES, isSiteStyle, siteStyleVars, type SiteAccent, type SiteStyle } from "@/lib/proof/site-style";
import styles from "./site-page.module.css";

/**
 * Root of a proof page that lets the visitor flip between the six site styles
 * (used on the public /u/demo showcase). The page content is server-rendered
 * and passed in as children; only the style and the switcher bar are client
 * state.
 */
export function ProofThemeRoot({
  initialStyle,
  accent,
  className,
  variant,
  children,
}: {
  initialStyle: SiteStyle;
  accent: SiteAccent;
  className: string;
  variant: string;
  children: ReactNode;
}) {
  const [style, setStyle] = useState<SiteStyle>(initialStyle);
  const active = SITE_STYLES.find((entry) => entry.id === style) ?? SITE_STYLES[0];
  return (
    <div
      className={className}
      style={siteStyleVars(style, accent) as CSSProperties}
      data-testid="proof-site-page"
      data-variant={variant}
      data-site-style={style}
      data-site-accent={accent}
    >
      <div className={styles.themeBar} data-testid="proof-theme-switcher">
        <div className={`${styles.wrap} ${styles.themeBarInner}`}>
          <span className={styles.themeBarLabel} id="proof-theme-switcher-label">
            Preview this page in another style
          </span>
          <div className={styles.themeBarOptions} role="radiogroup" aria-labelledby="proof-theme-switcher-label">
            {SITE_STYLES.map((entry) => (
              <button
                key={entry.id}
                type="button"
                role="radio"
                aria-checked={style === entry.id}
                className={styles.themeOption}
                data-testid={`proof-theme-option-${entry.id}`}
                onClick={() => {
                  if (isSiteStyle(entry.id)) setStyle(entry.id);
                }}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <span className={styles.themeBarHint} aria-live="polite">
            {active.description}
          </span>
        </div>
      </div>
      {children}
    </div>
  );
}

export default ProofThemeRoot;
