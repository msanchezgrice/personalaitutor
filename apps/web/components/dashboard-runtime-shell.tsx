import Link from "next/link";
import type { ReactNode } from "react";
import Script from "next/script";
import { CAREER_SWITCH_90D_PLAN, formatPassExpiryDate } from "@/lib/billing";
import { versionedAsset } from "@/lib/static-assets";
import type { DashboardRuntimeBootstrap } from "@/app/dashboard/_lib";
import { DashboardRoutePrefetcher } from "@/components/dashboard-route-prefetcher";
import { DashboardRouteHydrator } from "@/components/dashboard-route-hydrator";
import { DashboardSettingsMenu } from "@/components/dashboard-settings-menu";
import { DashboardNavLink } from "@/components/dashboard-nav-link";

type DashboardTab = "home" | "course" | "map" | "proof" | "chat" | "projects" | "social" | "ai-news" | "activity" | "profile";

type DashboardShellProps = {
  activeTab: DashboardTab;
  headerTitle: ReactNode;
  headerSubtitle?: ReactNode;
  headerActions?: ReactNode;
  hideHeaderActionsOnMobile?: boolean;
  operatorToolsHref?: string | null;
  billingPortalEnabled?: boolean;
  children: ReactNode;
  decor?: ReactNode;
  runtimeBootstrap?: DashboardRuntimeBootstrap | null;
  locked?: boolean;
  lockOverlay?: ReactNode;
  initialUser?: {
    name?: string | null;
    headline?: string | null;
    avatarUrl?: string | null;
    publicProfileUrl?: string | null;
    levelLabel?: string | null;
    levelSubtitle?: string | null;
    levelProgressPct?: number | null;
    levelProgressText?: string | null;
    /** "course" when the level comes from the course (the client runtime then leaves it alone). */
    levelSource?: "course" | "xp" | null;
  } | null;
};

type DashboardHref =
  | "/dashboard"
  | "/dashboard/course"
  | "/dashboard/map"
  | "/dashboard/proof"
  | "/dashboard/chat"
  | "/dashboard/projects"
  | "/dashboard/social"
  | "/dashboard/ai-news"
  | "/dashboard/updates";

type NavItem = {
  key: Exclude<DashboardTab, "profile">;
  href: DashboardHref;
  label: string;
  icon: string;
  activeClassName: string;
  iconClassName: string;
};

const navItems: NavItem[] = [
  {
    key: "home",
    href: "/dashboard",
    label: "Home",
    icon: "fa-house",
    activeClassName: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
    iconClassName: "text-emerald-400",
  },
  {
    key: "course",
    href: "/dashboard/course",
    label: "Course",
    icon: "fa-graduation-cap",
    activeClassName: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
    iconClassName: "text-emerald-400",
  },
  {
    key: "map",
    href: "/dashboard/map",
    label: "Career Map",
    icon: "fa-route",
    activeClassName: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
    iconClassName: "text-emerald-400",
  },
  {
    key: "proof",
    href: "/dashboard/proof",
    label: "Proof Studio",
    icon: "fa-award",
    activeClassName: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
    iconClassName: "text-emerald-400",
  },
  {
    key: "chat",
    href: "/dashboard/chat",
    label: "Chat Tutor",
    icon: "fa-message",
    activeClassName: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
    iconClassName: "text-emerald-400",
  },
  {
    key: "projects",
    href: "/dashboard/projects",
    label: "Projects",
    icon: "fa-folder-open",
    activeClassName: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
    iconClassName: "text-emerald-400",
  },
  // The social-drafts entry was removed from the nav (rebuild dashboard batch
  // item 5). The route and its hydration remain for direct URL access.
  {
    key: "ai-news",
    href: "/dashboard/ai-news",
    label: "AI News",
    icon: "fa-newspaper",
    activeClassName: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
    iconClassName: "text-emerald-400",
  },
  {
    key: "activity",
    href: "/dashboard/updates",
    label: "Activity",
    icon: "fa-clock-rotate-left",
    activeClassName: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
    iconClassName: "text-emerald-400",
  },
];

function navLinkClassName(active: boolean, activeClassName: string) {
  if (active) {
    return "flex items-center gap-3 px-4 py-2.5 rounded-lg transition " + activeClassName;
  }
  return "flex items-center gap-3 px-4 py-2.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition group";
}

function navIconClassName(item: NavItem, active: boolean) {
  if (active) {
    return "fa-solid " + item.icon + " w-5 text-center " + item.iconClassName;
  }
  return "fa-solid " + item.icon + " w-5 text-center";
}

export function DashboardShell({
  activeTab,
  headerTitle,
  headerSubtitle,
  headerActions,
  hideHeaderActionsOnMobile = false,
  operatorToolsHref: _operatorToolsHref = null,
  billingPortalEnabled = false,
  children,
  decor,
  runtimeBootstrap = null,
  locked = false,
  lockOverlay = null,
  initialUser,
}: DashboardShellProps) {
  const displayName = initialUser?.name?.trim() || "Learner";
  // Pages resolve the role label (never the legacy "AI Builder" persona — UX audit F7).
  const displayHeadline = initialUser?.headline?.trim() || "Learner";
  const avatarUrl = initialUser?.avatarUrl?.trim();
  const initials = displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  // Published learners get /u/{handle}; without one the link is hidden, never "#".
  const publicProfileUrl = initialUser?.publicProfileUrl?.trim().replace(/\/+$/, "") || null;
  const levelLabel = initialUser?.levelLabel?.trim() || "Level 1";
  const levelSubtitle = initialUser?.levelSubtitle?.trim() || "Starter Builder";
  const levelProgressPct = Math.max(0, Math.min(100, Number(initialUser?.levelProgressPct ?? 0)));
  const levelProgressText = initialUser?.levelProgressText?.trim() || "Start building to level up";
  const passExpiryLabel =
    runtimeBootstrap?.billing?.planType === CAREER_SWITCH_90D_PLAN &&
    runtimeBootstrap.billing.status === "active"
      ? formatPassExpiryDate(runtimeBootstrap.billing.passExpiresAt)
      : null;
  const runtimeBootstrapJson = runtimeBootstrap
    ? JSON.stringify(runtimeBootstrap).replace(/</g, "\\u003c")
    : null;
  return (
    <>
      {runtimeBootstrapJson ? (
        <script
          id="aitutor-dashboard-bootstrap"
          type="application/json"
          dangerouslySetInnerHTML={{ __html: runtimeBootstrapJson }}
        />
      ) : null}
      <DashboardRouteHydrator />
      <DashboardRoutePrefetcher />
      <div className="relative min-h-screen">
        <div
          data-dashboard-shell-content="1"
          data-dashboard-shell-locked={locked ? "1" : undefined}
          className={locked ? "pointer-events-none select-none opacity-35 blur-[5px]" : ""}
        >
          <div
            data-gemini-shell="1"
            className="bg-[#0f111a] text-white lg:flex lg:h-screen lg:overflow-hidden min-h-screen text-sm"
            suppressHydrationWarning
          >
            <aside
              aria-label="Workspace"
              id="dashboard-sidebar"
              className="w-full lg:w-72 glass border-y-0 border-l-0 rounded-none flex flex-col lg:h-full bg-black/20 flex-shrink-0 z-20 relative"
            >
              <div className="p-6">
                <button type="button" data-mobile-nav-close="1" aria-label="Close menu"
                  className="lg:hidden absolute right-2 top-3 h-11 w-11 text-lg">
                  <span aria-hidden="true">×</span>
                </button>
                <Link
                  href="/"
                  className="flex items-center gap-2 mb-8"
                  data-analytics-event="dashboard_brand_clicked"
                  data-analytics-location="sidebar"
                  data-analytics-destination="/"
                >
                  <img src="/assets/branding/logo-mark.svg" alt="" width={32} height={32} className="w-8 h-8 rounded-lg" />
                  <span className="font-display font-bold text-lg tracking-tight text-white">My AI Skill Tutor</span>
                </Link>

                <DashboardNavLink
                  href="/dashboard/profile"
                  className={
                    activeTab === "profile"
                      ? "flex items-center gap-3 p-3 rounded-lg border border-white/20 bg-white/5 mb-8 cursor-pointer shadow-[0_0_15px_rgba(255,255,255,0.05)]"
                      : "flex items-center gap-3 p-3 rounded-lg hover:bg-white/5 transition border border-transparent hover:border-white/10 mb-8 cursor-pointer"
                  }
                  aria-current={activeTab === "profile" ? "page" : undefined}
                  data-sidebar-profile="1"
                  data-analytics-event="dashboard_nav_clicked"
                  data-analytics-location="sidebar_profile"
                  data-analytics-tab="profile"
                  data-analytics-destination="/dashboard/profile"
                >
                  {avatarUrl ? (
                    <img src={avatarUrl} width={40} height={40} className="w-10 h-10 rounded-full object-cover" alt="" />
                  ) : (
                    <span className="w-10 h-10 shrink-0 font-semibold rounded-full bg-cobalt-100 text-cobalt-700 grid place-items-center" aria-hidden="true">{initials}</span>
                  )}
                  <div className="overflow-hidden">
                    <div data-sidebar-profile-name="1" className="font-medium text-white truncate min-h-[1.25rem]">
                      {displayName}
                    </div>
                    <div data-sidebar-profile-role="1" className="text-xs text-emerald-400 truncate min-h-[1rem]">
                      {displayHeadline}
                    </div>
                  </div>
                </DashboardNavLink>

                <nav aria-label="Dashboard" className="space-y-1">
                  {navItems.map((item) => {
                    const active = activeTab === item.key;
                    return (
                      <DashboardNavLink
                        key={item.href}
                        href={item.href}
                        className={navLinkClassName(active, item.activeClassName)}
                        aria-current={active ? "page" : undefined}
                        data-analytics-event="dashboard_nav_clicked"
                        data-analytics-location="sidebar_nav"
                        data-analytics-tab={item.key}
                        data-analytics-destination={item.href}
                      >
                        <i className={navIconClassName(item, active)} aria-hidden="true" />
                        <span>{item.label}</span>
                      </DashboardNavLink>
                    );
                  })}
                </nav>
              </div>

              <div className="mt-auto p-6 space-y-4">
                <div
                  data-sidebar-level-card="1"
                  data-sidebar-level-source={initialUser?.levelSource ?? undefined}
                  className="p-4 rounded-xl relative overflow-hidden bg-cobalt-50"
                >
                  <div data-sidebar-level-label="1" className="flex items-center gap-2 text-white font-medium mb-1">
                    {levelLabel}
                  </div>
                  <p data-sidebar-level-subtitle="1" className="text-xs text-gray-400 mb-3">{levelSubtitle}</p>
                  <div className="w-full bg-black/40 h-1.5 rounded-full">
                    <div
                      data-sidebar-level-progress="1"
                      className="bg-cobalt-500 h-full rounded-full"
                      style={{ width: `${levelProgressPct}%` }}
                    ></div>
                  </div>
                  <p data-sidebar-level-progress-text="1" className="text-xs text-gray-500 mt-2">{levelProgressText}</p>
                </div>

                {passExpiryLabel ? (
                  <div
                    data-pass-expiry="1"
                    className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-100"
                  >
                    <div className="font-semibold text-white">90-Day Career Switch</div>
                    <div className="mt-0.5 text-[11px] text-emerald-300">Access until {passExpiryLabel}</div>
                  </div>
                ) : null}

                <a
                  href={publicProfileUrl ?? "/dashboard/profile"}
                  aria-hidden={publicProfileUrl ? undefined : "true"}
                  tabIndex={publicProfileUrl ? undefined : -1}
                  style={publicProfileUrl ? undefined : { display: "none" }}
                  data-public-profile-link="1"
                  data-analytics-event="public_profile_clicked"
                  data-analytics-location="sidebar"
                  data-analytics-destination={publicProfileUrl ?? "/dashboard/profile"}
                  className="flex items-center justify-between px-4 py-2 text-gray-400 text-xs border border-white/10 rounded-lg transition"
                >
                  <span className="flex items-center gap-2">
                    <i className="fa-solid fa-globe"></i> Public Profile
                  </span>
                  <i className="fa-solid fa-arrow-up-right-from-square"></i>
                </a>

                <p data-dashboard-legal-links="1" className="flex justify-center gap-4 text-[11px] text-gray-500">
                  <a href="/privacy" className="hover:text-gray-300 transition" data-testid="dashboard-privacy-link">
                    Privacy
                  </a>
                  <a href="/terms" className="hover:text-gray-300 transition" data-testid="dashboard-terms-link">
                    Terms
                  </a>
                </p>
              </div>
            </aside>

            <main className="flex-1 flex flex-col lg:h-full relative overflow-y-auto w-full min-w-0">
              {decor}
              <header
                data-dashboard-header="1"
                className="h-20 flex items-center px-4 md:px-8 lg:px-10 border-b border-white/5 sticky top-0 bg-[#0f111a]/80 backdrop-blur-xl z-10 flex-shrink-0"
              >
                <button
                  id="dashboard-mobile-nav-toggle"
                  type="button"
                  data-mobile-nav-toggle="1"
                  aria-controls="dashboard-sidebar"
                  aria-expanded="false"
                  aria-label="Open menu"
                  className="lg:hidden inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-gray-200"
                >
                  <i className="fa-solid fa-bars text-sm"></i>
                </button>
                <div data-dashboard-header-title="1" className="min-w-0 flex-1">
                  <h1 className="text-xl font-display font-semibold break-words">{headerTitle}</h1>
                  {headerSubtitle ? <p className="text-xs text-gray-400">{headerSubtitle}</p> : null}
                </div>
                {headerActions ? (
                  <div
                    data-dashboard-header-actions="1"
                    data-mobile-hidden={hideHeaderActionsOnMobile ? "1" : undefined}
                    className={`${hideHeaderActionsOnMobile ? "hidden lg:flex" : "flex"} items-center gap-4`}
                  >
                    {headerActions}
                  </div>
                ) : null}
                <div data-dashboard-header-settings="1" className="flex flex-shrink-0 items-center justify-end gap-2">
                  {passExpiryLabel ? (
                    <span
                      data-header-pass-expiry="1"
                      title={`90-Day Career Switch access until ${passExpiryLabel}`}
                      className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-200"
                    >
                      <i className="fa-regular fa-calendar-check text-emerald-400" aria-hidden="true"></i>
                      <span>Access until {passExpiryLabel}</span>
                    </span>
                  ) : null}
                  <DashboardSettingsMenu
                    signedIn={Boolean(runtimeBootstrap?.auth.userId)}
                    billingPortalEnabled={billingPortalEnabled}
                  />
                </div>
              </header>
              <div data-dashboard-route="1" className="contents">
                {children}
              </div>
            </main>
          </div>
        </div>
        {lockOverlay}
      </div>
      <Script src={versionedAsset("/gemini-runtime.js")} strategy="afterInteractive" />
    </>
  );
}
