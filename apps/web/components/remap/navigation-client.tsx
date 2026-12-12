"use client";

import React, { createContext, useContext, useEffect, useRef, type ReactNode } from "react";

// This bit comes from the trusted request header in the root layout. Static guide
// pages need the same navigation as / without a second Clerk request or a flash.
const Session = createContext(false);

export function NavigationSession({ signedIn, children }: { signedIn: boolean; children?: ReactNode }) {
  return <Session.Provider value={signedIn}>{children}</Session.Provider>;
}

export function AccountLink({ signedIn, mobile = false }: { signedIn: boolean; mobile?: boolean }) {
  const session = useContext(Session);
  const active = session || signedIn;
  return (
    <a
      href={active ? "/dashboard/?welcome=1" : "/sign-in?redirect_url=/dashboard/"}
      className={mobile ? "rm-mobile-nav__auth" : "rm-btn rm-btn--secondary rm-btn--sm"}
      data-testid={mobile ? "nav-auth-mobile" : active ? "nav-dashboard" : "nav-log-in"}
    >
      {active ? "Dashboard" : "Log in"}
    </a>
  );
}

export function MobileNavigation({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    function dismissOutside(event: Event) {
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    }
    function onEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || !menu?.open) return;
      event.preventDefault();
      menu.open = false;
      menu.querySelector("summary")?.focus();
    }
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("focusin", dismissOutside);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("focusin", dismissOutside);
      document.removeEventListener("keydown", onEscape);
    };
  }, []);

  return (
    <details className="rm-mobile-nav" ref={ref}>
      <summary className="rm-mobile-nav__trigger" aria-label="Menu">
        <span aria-hidden="true">Menu</span>
      </summary>
      <div
        className="rm-mobile-nav__panel"
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a") && ref.current) ref.current.open = false;
        }}
      >
        {children}
      </div>
    </details>
  );
}
