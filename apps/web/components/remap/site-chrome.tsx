import React, { type ReactNode } from "react";
import { AccountLink, MobileNavigation } from "./navigation-client";
import { BRAND_NAME, BRAND_FACEBOOK_URL, BRAND_LINKEDIN_URL, BRAND_X_URL } from "@/lib/site";

/**
 * Header and footer for every public "remap" page (landing, /map, /remapped,
 * public proof pages). HTML links with a progressively enhanced mobile menu.
 *
 * Plain <a> tags on purpose: several targets are hash links or routes owned by
 * other workstreams, and typedRoutes would reject them on <Link>.
 */

export type RemapNavKey = "how" | "roles" | "tools" | "gallery" | "pricing" | "guides" | null;

type RemapSiteHeaderProps = {
  active?: RemapNavKey;
  /** When true the secondary action becomes "Dashboard" instead of "Log in". */
  signedIn?: boolean;
  /** Replace the primary call to action (default: "Find your new title" -> /map). */
  primaryAction?: { href: string; label: string; testId?: string; agentAction?: string };
  /** Hide the primary action, e.g. on /map itself. */
  hidePrimaryAction?: boolean;
};

/**
 * Plain names for what a visitor gets. The proof section of the home page and
 * the weekly routes (/remapped) are in the footer, under plain names too.
 * Exported so tests can check the order and the labels.
 */
export const NAV: ReadonlyArray<{ key: Exclude<RemapNavKey, null>; href: string; label: string }> = [
  { key: "how", href: "/#how", label: "How it works" },
  { key: "roles", href: "/roles", label: "Job titles" },
  { key: "tools", href: "/tools", label: "Free tools" },
  { key: "gallery", href: "/gallery", label: "Examples" },
  { key: "pricing", href: "/pricing", label: "Pricing" },
  { key: "guides", href: "/learn", label: "Guides" },
];

export function RemapBrand({ href = "/" }: { href?: string }) {
  return (
    <a href={href} className="rm-brand" data-testid="remap-brand">
      <img src="/assets/branding/logo-mark.svg" alt="" width={38} height={38} />
      <span>{BRAND_NAME}</span>
    </a>
  );
}

export function RemapSiteHeader({ active = null, signedIn = false, primaryAction, hidePrimaryAction = false }: RemapSiteHeaderProps) {
  const primary: NonNullable<RemapSiteHeaderProps["primaryAction"]> = primaryAction ?? {
    href: "/map",
    label: "Get my free map",
    testId: "cta-map-career-nav",
  };
  return (
    <header className="rm-header">
      <div className="rm-container rm-header__inner">
        <RemapBrand />
        <nav className="rm-nav" aria-label="Main">
          {NAV.map((item) => (
            <a key={item.key} href={item.href} aria-current={active === item.key ? "page" : undefined}>
              {item.label}
            </a>
          ))}
        </nav>
        <div className="rm-header__actions">
          <AccountLink signedIn={signedIn} />
          {hidePrimaryAction ? null : (
            <a
              href={primary.href}
              className="rm-btn rm-btn--primary rm-btn--sm"
              data-testid={primary.testId ?? "cta-map-career-nav"}
              data-agent-action={primary.agentAction ?? "start-career-map"}
            >
              {primary.label}
            </a>
          )}
          <MobileNavigation>
              {NAV.map((item) => (
                <a key={item.key} href={item.href} aria-current={active === item.key ? "page" : undefined}>
                  {item.label}
                </a>
              ))}
              {!hidePrimaryAction && <a href={primary.href} data-agent-action={primary.agentAction ?? "start-career-map"}>{primary.label}</a>}
              <AccountLink signedIn={signedIn} mobile />
          </MobileNavigation>
        </div>
      </div>
    </header>
  );
}

/**
 * Footer links, grouped. Each destination appears once; the legal pages sit in
 * the bottom row. Exported so tests can check every destination is listed.
 */
export const FOOTER_GROUPS: ReadonlyArray<{
  heading: string;
  links: ReadonlyArray<{ href: string; label: string; testId?: string }>;
}> = [
  {
    heading: "Product",
    links: [
      { href: "/map", label: "Career map" },
      { href: "/#proof", label: "Show employers your work", testId: "footer-proof" },
      { href: "/assessment", label: "AI skills assessment" },
      { href: "/pricing", label: "Pricing" },
      { href: "/employers", label: "For employers" },
    ],
  },
  {
    heading: "Tools",
    links: [
      { href: "/tools", label: "Free tools", testId: "footer-tools" },
      { href: "/roles", label: "Job-title index", testId: "footer-roles" },
      { href: "/tools/job-search", label: "Job search by title" },
    ],
  },
  {
    heading: "Learn",
    links: [
      { href: "/learn", label: "Guides" },
      { href: "/remapped", label: "Weekly career routes", testId: "footer-remapped" },
      { href: "/gallery", label: "Sites learners built" },
    ],
  },
];

export const FOOTER_LEGAL: ReadonlyArray<{ href: string; label: string; testId: string }> = [
  { href: "/privacy", label: "Privacy", testId: "footer-privacy" },
  { href: "/terms", label: "Terms", testId: "footer-terms" },
];

/** Extra links passed as children go in the bottom row, after the legal links. */
export function RemapSiteFooter({ children }: { children?: ReactNode }) {
  return (
    <footer className="rm-footer">
      <div className="rm-container rm-footer__inner">
        <span className="rm-footer__brand">
          <img src="/assets/branding/logo-mark.svg" alt="" width={28} height={28} />
          {BRAND_NAME}
        </span>
        {FOOTER_GROUPS.map((group) => (
          <nav key={group.heading} className="rm-footer__group" aria-label={group.heading}>
            <h2 className="rm-footer__heading">{group.heading}</h2>
            <ul className="rm-footer__links">
              {group.links.map((link) => (
                <li key={link.href}>
                  <a href={link.href} data-testid={link.testId}>
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="rm-container rm-footer__bottom">
        {FOOTER_LEGAL.map((link) => (
          <a key={link.href} href={link.href} data-testid={link.testId}>
            {link.label}
          </a>
        ))}
        {children}
        <nav className="rm-footer__social" aria-label="Social profiles">
          <a href={BRAND_LINKEDIN_URL} rel="me noreferrer" target="_blank">LinkedIn</a>
          <a href={BRAND_FACEBOOK_URL} rel="me noreferrer" target="_blank">Facebook</a>
          <a href={BRAND_X_URL} rel="me noreferrer" target="_blank" aria-label="My AI Skill Tutor on X">X</a>
        </nav>
      </div>
    </footer>
  );
}
