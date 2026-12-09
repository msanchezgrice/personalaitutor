"use client";

import React, { useState, type ReactNode } from "react";
import { PROOF_WEBSITE_THEMES, isProofWebsiteTheme, type ProofWebsiteTheme } from "@/lib/proof/website-config";
import styles from "./site-page.module.css";

/**
 * Root of a themed proof page that lets the visitor flip between the three
 * website themes (used on the public /u/demo showcase). The page content is
 * server-rendered and passed in as children; only the theme attribute and the
 * switcher bar are client state.
 */
export function ProofThemeRoot({
  initialTheme,
  className,
  variant,
  children,
}: {
  initialTheme: ProofWebsiteTheme;
  className: string;
  variant: string;
  children: ReactNode;
}) {
  const [theme, setTheme] = useState<ProofWebsiteTheme>(initialTheme);
  const active = PROOF_WEBSITE_THEMES.find((entry) => entry.id === theme) ?? PROOF_WEBSITE_THEMES[0];
  return (
    <div className={className} data-testid="proof-site-page" data-variant={variant} data-proof-theme={theme}>
      <div className={styles.themeBar} data-testid="proof-theme-switcher">
        <div className={`rm-container rm-container--narrow ${styles.themeBarInner}`}>
          <span className={styles.themeBarLabel} id="proof-theme-switcher-label">
            Preview this page in a website theme
          </span>
          <div className={styles.themeBarOptions} role="radiogroup" aria-labelledby="proof-theme-switcher-label">
            {PROOF_WEBSITE_THEMES.map((entry) => (
              <button
                key={entry.id}
                type="button"
                role="radio"
                aria-checked={theme === entry.id}
                className={styles.themeOption}
                data-testid={`proof-theme-option-${entry.id}`}
                onClick={() => {
                  if (isProofWebsiteTheme(entry.id)) setTheme(entry.id);
                }}
              >
                <span className={styles.themeSwatches} aria-hidden="true">
                  {entry.swatches.map((color) => (
                    <span key={color} style={{ background: color }} />
                  ))}
                </span>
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
