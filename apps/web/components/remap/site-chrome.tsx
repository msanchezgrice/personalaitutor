import React, { type ReactNode } from "react";
import { BRAND_NAME } from "@/lib/site";

/**
 * Header and footer for every public "remap" page (landing, /map, /remapped,
 * public proof pages). Server components, no client JS.
 *
 * Plain <a> tags on purpose: several targets are hash links or routes owned by
 * other workstreams, and typedRoutes would reject them on <Link>.
 */

export type RemapNavKey = "how" | "proof" | "remapped" | "pricing" | "guides" | "gallery" | null;

type RemapSiteHeaderProps = {
  active?: RemapNavKey;
  /** When true the secondary action becomes "Dashboard" instead of "Log in". */
  signedIn?: boolean;
  /** Replace the primary call to action (default: "Find your new title" -> /map). */
  primaryAction?: { href: string; label: string; testId?: string; agentAction?: string };
  /** Hide the primary action, e.g. on /map itself. */
  hidePrimaryAction?: boolean;
};

const NAV: Array<{ key: Exclude<RemapNavKey, null>; href: string; label: string }> = [
  { key: "how", href: "/#how", label: "How it works" },
  { key: "proof", href: "/#proof", label: "Proof" },
  { key: "remapped", href: "/remapped", label: "Remapped" },
  { key: "gallery", href: "/gallery", label: "Gallery" },
  { key: "pricing", href: "/pricing", label: "Pricing" },
  { key: "guides", href: "/learn", label: "Guides" },
];

/**
 * Extra links in the phone menu only: the desktop bar is full at six items,
 * while the stacked menu has room. Both are also in the footer.
 */
const MOBILE_EXTRA_NAV: Array<{ href: string; label: string; testId: string }> = [
  { href: "/roles", label: "Job-title index", testId: "nav-mobile-roles" },
  { href: "/tools", label: "Free tools", testId: "nav-mobile-tools" },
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
    label: "Remap my résumé",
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
          {signedIn ? (
            <a href="/dashboard/?welcome=1" className="rm-btn rm-btn--secondary rm-btn--sm" data-testid="nav-dashboard">
              Dashboard
            </a>
          ) : (
            <a href="/sign-in?redirect_url=/dashboard/" className="rm-btn rm-btn--secondary rm-btn--sm" data-testid="nav-log-in">
              Log in
            </a>
          )}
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
          <details className="rm-mobile-nav">
            <summary className="rm-mobile-nav__trigger" aria-label="Open menu">
              <span aria-hidden="true">Menu</span>
            </summary>
            <div className="rm-mobile-nav__panel">
              {NAV.map((item) => (
                <a key={item.key} href={item.href} aria-current={active === item.key ? "page" : undefined}>
                  {item.label}
                </a>
              ))}
              {MOBILE_EXTRA_NAV.map((item) => (
                <a key={item.href} href={item.href} data-testid={item.testId}>
                  {item.label}
                </a>
              ))}
              <a
                href={signedIn ? "/dashboard/?welcome=1" : "/sign-in?redirect_url=/dashboard/"}
                className="rm-mobile-nav__auth"
                data-testid="nav-auth-mobile"
              >
                {signedIn ? "Dashboard" : "Log in"}
              </a>
            </div>
          </details>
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
      { href: "/remapped", label: "Remapped" },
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
      </div>
    </footer>
  );
}
