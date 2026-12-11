import { Suspense } from "react";
import Link from "next/link";
import type { Route } from "next";
import { resolveLearnerRoleLabel } from "@aitutor/shared";
import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-runtime-shell";
import { DashboardGreeting } from "@/components/dashboard-greeting";
import { BillingGateOverlay } from "@/components/billing-gate-overlay";
import { DashboardEntryTracking } from "@/components/dashboard-entry-tracking";
import { FbCompleteRegistrationOnDashboard } from "@/components/fb-complete-registration-on-dashboard";
import { DailyActionCard } from "@/components/daily-action-card";
import { ReadinessScoreCard } from "@/components/readiness-score-card";
import { WeeklyFocusCard } from "@/components/weekly-focus-card";
import { YourRouteCard } from "@/components/dashboard/route-card";
import { loadLearnerCareerMap, loadYourRouteCard } from "@/components/dashboard/route-data";
import { buildDashboardRuntimeBootstrap, getDashboardBillingGateState, getDashboardServerState } from "@/app/dashboard/_lib";
import {
  billingGateBackAction,
  buildOnboardingReportReturnUrl,
  resolveBillingGatePlanParam,
  shouldAutoStartBillingResume,
  sanitizeDashboardReturnTo,
} from "@/lib/billing";
import { getDailyActionWithStreak } from "@/lib/daily-action";
import { getWeeklyFocusCard } from "@/lib/plan-progress";
import { getReadinessScoreCard } from "@/lib/readiness-score";
// Live E2E fix (2026-07-07 finding #3): shared sanitizer excludes chat/event
// bookkeeping ("AI Tutor reply generated for: ...") from hero copy.
import { sanitizeDashboardCopy } from "@/lib/dashboard-copy";

function summarize(value: string | null | undefined, fallback: string, maxChars = 180) {
  const cleaned = String(value || "").replace(/\s+/g, " ").trim();
  const base = cleaned || fallback;
  if (base.length <= maxChars) return base;
  return `${base.slice(0, Math.max(0, maxChars - 3)).trim()}...`;
}

function readQueryParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

type HomeCardsData = {
  dailyActionView: Awaited<ReturnType<typeof getDailyActionWithStreak>> | null;
  readinessCard: Awaited<ReturnType<typeof getReadinessScoreCard>> | null;
  weeklyFocusCard: Awaited<ReturnType<typeof getWeeklyFocusCard>> | null;
  yourRouteCard: Awaited<ReturnType<typeof loadYourRouteCard>> | null;
};

/**
 * The four Home cards need only the learner's profile id, so they load side by
 * side and alongside the dashboard summary rather than after it. Every loader
 * keeps its own fallback, so this promise never rejects.
 */
async function loadHomeCards(learnerProfileId: string, published: boolean): Promise<HomeCardsData> {
  const [dailyActionView, readinessCard, weeklyFocusCard, yourRouteCard] = await Promise.all([
    // Today's action + streak (Phase 3.3/3.5) — read-only here; generation and
    // completion go through /api/daily-action from the client card.
    getDailyActionWithStreak({ learnerProfileId }).catch(() => null),
    // AI-readiness score card (batch item 1) — the score is the product's spine.
    // Read-only here; history lives in assessment_report_history. Failure
    // degrades to the CTA state, never a crash.
    getReadinessScoreCard(learnerProfileId).catch(() => ({ hasReport: false as const })),
    // "This week's focus" card (spine phase 3): the learner's current 30-day
    // plan week. Null (card hidden) for users without a linked plan — failure
    // degrades to hidden, never a crash.
    getWeeklyFocusCard(learnerProfileId).catch(() => null),
    // "Your route" card (career map + Proof Studio, 2026-11-25): old title ->
    // new title and the next proof step, or a prompt to draw a map. Failure
    // degrades to hidden, never a crash.
    loadYourRouteCard({ learnerProfileId, published }).catch(() => null),
  ]);
  return { dailyActionView, readinessCard, weeklyFocusCard, yourRouteCard };
}

/** Streams the Home cards in when they are ready; the rest of Home does not wait for them. */
async function HomeCards({ cards }: { cards: Promise<HomeCardsData> }) {
  const { dailyActionView, readinessCard, weeklyFocusCard, yourRouteCard } = await cards;
  return (
    <>
      {yourRouteCard ? <YourRouteCard data={yourRouteCard} /> : null}

      {readinessCard ? <ReadinessScoreCard card={readinessCard} /> : null}

      {weeklyFocusCard ? <WeeklyFocusCard card={weeklyFocusCard} /> : null}

      {dailyActionView ? (
        <DailyActionCard
          initialAction={
            dailyActionView.action
              ? {
                  title: dailyActionView.action.title,
                  minutes: dailyActionView.action.minutes,
                  gapRef: dailyActionView.action.gapRef,
                  artifactRef: dailyActionView.action.artifactRef,
                  status: dailyActionView.action.status,
                  scoreDelta: dailyActionView.action.scoreDelta,
                  scoreDeltaReason: dailyActionView.action.scoreDeltaReason,
                }
              : null
          }
          initialStreak={dailyActionView.streak}
        />
      ) : null}
    </>
  );
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const billingIntent = readQueryParam(params.billing);
  const checkoutSessionId = readQueryParam(params.session_id);
  const onboardingSessionId = readQueryParam(params.onboardingSessionId);
  const returnTo = sanitizeDashboardReturnTo(readQueryParam(params.return_to));
  const returnToReport = buildOnboardingReportReturnUrl(onboardingSessionId);
  const autoStartBillingCheckout = shouldAutoStartBillingResume({
    billingResume: readQueryParam(params.billing_resume),
    plan: readQueryParam(params.plan),
  });
  // Old `?plan=year` links fall back to the default offer: the annual plan is retired.
  const defaultBillingPlan = resolveBillingGatePlanParam(readQueryParam(params.plan));
  const resumeEmailDeliveryId = readQueryParam(params.email_delivery_id) || null;
  const resumeEmailCampaignKey = readQueryParam(params.email_campaign_key) || null;
  const stateOptions = {
    checkoutSessionId: billingIntent === "success" ? checkoutSessionId : null,
    onboardingSessionId,
  };
  // Shared with the layout and with getDashboardServerState (React cache), so
  // this does not add a round trip. It includes the career map link, so the
  // route card below always reads a linked map.
  const billingGate = await getDashboardBillingGateState(stateOptions);
  const cardsProfile = billingGate.accessAllowed ? billingGate.profile : null;
  // Started before the summary is awaited, so the cards load alongside it.
  const homeCards = cardsProfile?.id ? loadHomeCards(cardsProfile.id, Boolean(cardsProfile.published)) : null;
  const state = await getDashboardServerState(stateOptions);
  // The gate's secondary button: back to the onboarding report, the linked
  // Career Map, or the free map (never an empty report).
  const gateBack = !state.billing.accessAllowed
    ? billingGateBackAction({
        onboardingSessionId,
        careerMapToken: onboardingSessionId
          ? null
          : await loadLearnerCareerMap(billingGate.profile?.id).then((map) => (map.status === "ok" ? map.value.token : null)),
      })
    : null;

  if (billingIntent === "success" && state.billing.accessAllowed && returnTo !== "/dashboard") {
    const redirectUrl = new URL(returnTo, "https://www.myaiskilltutor.com");
    redirectUrl.searchParams.set("billing", "success");
    if (checkoutSessionId) {
      redirectUrl.searchParams.set("session_id", checkoutSessionId);
    }
    if (state.billing.subscription?.planType) {
      redirectUrl.searchParams.set("plan", state.billing.subscription.planType);
    }
    redirect(`${redirectUrl.pathname}${redirectUrl.search}` as Parameters<typeof redirect>[0]);
  }

  const user = state.user;
  const summary = state.summary;
  const activeProject = state.activeProject;
  const completedProject = state.completedProject;
  const topRecommendation = summary?.moduleRecommendations?.[0] ?? null;
  const gamification = summary?.gamification ?? null;
  const unlockedAchievements = gamification?.achievements.filter((achievement) => achievement.unlocked).slice(0, 3) ?? [];
  const unlockedBadges = gamification?.badges.filter((badge) => badge.unlocked).slice(0, 4) ?? [];
  const hasVerifiedSkills = Boolean(user?.skills?.some((skill) => skill.status === "verified"));
  const hasBuiltOrVerifiedSkills = Boolean(user?.skills?.some((skill) => skill.status === "built" || skill.status === "verified"));
  // Module names get an explicit qualifier wherever they could read as a
  // project title (naming-collision fix, external QA finding A).
  const activeCard = activeProject || (topRecommendation
    ? {
        title: `Module: ${topRecommendation.title}`,
        description: topRecommendation.summary,
      }
    : {
        title: "Module: Introduction to LLMs",
        description: "Start this module to build LLM fundamentals and ship your first practical artifact.",
      });
  // Progress derives from the same module-step state the workbench shows —
  // never a hard-coded percent (cross-surface coherence, finding B).
  const activeModuleSteps = activeProject?.moduleSteps ?? [];
  const activeStepsDone = activeModuleSteps.filter((step) => step.status === "completed").length;
  const activeProgressPct = activeModuleSteps.length
    ? Math.round((activeStepsDone / activeModuleSteps.length) * 100)
    : 0;
  // Product copy only: event-log and build-log lines are bookkeeping and
  // leaked into the hero in live QA (2026-12-08). Mirrors gemini-runtime.js.
  const todayUpdateText = summarize(
    sanitizeDashboardCopy(summary?.dailyUpdate?.summary),
    "You are set up for focused progress today. Pick one concrete task and ship it.",
  );
  const continuationText = summarize(
    activeProject?.title
      ? `Continue ${activeProject.title} and finish its next step.`
      : "Open your module workbench and finish the first step. Ask Chat Tutor when you get stuck.",
    "Open your module workbench and finish the first step. Ask Chat Tutor when you get stuck.",
    200,
  );
  const skills = user?.skills?.length && hasBuiltOrVerifiedSkills
    ? user.skills
      .filter((skill) => skill.status === "verified" || skill.status === "built")
      .slice(0, 3)
      .map((skill) => ({
        label: skill.skill,
        accent: skill.status === "verified",
        suffix: skill.status === "verified" ? " (Verified)" : " (Built)",
      }))
    : (summary?.moduleRecommendations?.slice(0, 3).map((track, index) => ({
        label: track.title,
        accent: index === 0,
        suffix: index === 0 ? " · Module (Start here)" : " · Module (Next)",
      })) ?? []);
  const hasAnyStartedStep = Boolean(summary?.projects.some((project) => project.moduleSteps.some((step) => step.status !== "not_started")));
  const shouldShowFtue = readQueryParam(params.welcome) === "1" || !hasAnyStartedStep;
  return (
    <>
      <Suspense fallback={null}>
        <FbCompleteRegistrationOnDashboard />
      </Suspense>
      {state.seed?.userId ? (
        <DashboardEntryTracking
          billingIntent={billingIntent || null}
          checkoutSessionId={checkoutSessionId || null}
          onboardingSessionId={onboardingSessionId || null}
          planType={state.billing.subscription?.planType ?? null}
          locked={!state.billing.accessAllowed}
        />
      ) : null}
      <DashboardShell
        activeTab="home"
        headerTitle={<DashboardGreeting greeting={state.greeting} />}
        headerSubtitle="Welcome to your dashboard. Let's start with one focused win."
        operatorToolsHref={state.operatorToolsUrl}
        billingPortalEnabled={Boolean(state.billing.subscription)}
        runtimeBootstrap={buildDashboardRuntimeBootstrap(state)}
        locked={!state.billing.accessAllowed}
        lockOverlay={!state.billing.accessAllowed ? (
          <BillingGateOverlay
            returnTo={returnTo}
            returnToReport={gateBack?.href ?? returnToReport}
            backLabel={gateBack?.label}
            autoStart={autoStartBillingCheckout}
            defaultPlan={defaultBillingPlan}
            billingStatus={state.billing.status}
            existingPlanType={state.billing.subscription?.planType ?? null}
            resumeEmailDeliveryId={resumeEmailDeliveryId}
            resumeEmailCampaignKey={resumeEmailCampaignKey === "billing_checkout_reminder_1h" || resumeEmailCampaignKey === "billing_checkout_reminder_24h"
              ? resumeEmailCampaignKey
              : null}
            billingPortalEnabled={Boolean(state.billing.subscription)}
          />
        ) : null}
        initialUser={{
          name: user?.name ?? state.seed?.name ?? "Learner",
          headline: resolveLearnerRoleLabel({ headline: user?.headline, careerPathId: user?.careerPathId }),
          avatarUrl: user?.avatarUrl ?? state.seed?.avatarUrl ?? null,
          publicProfileUrl: state.publicProfileUrl,
          levelLabel: state.sidebarLevel.label,
          levelSubtitle: state.sidebarLevel.subtitle,
          levelProgressPct: state.sidebarLevel.progressPct,
          levelProgressText: state.sidebarLevel.progressText,
          levelSource: state.sidebarLevel.source,
        }}
      >
        <div className="relative p-10 max-w-6xl mx-auto w-full pb-24">
          <div data-dashboard-home-content="1">
          <div
            data-dashboard-home-hero="1"
            className="glass-panel p-6 rounded-2xl mb-8 flex flex-col md:flex-row items-center justify-between gap-6 border border-emerald-500/30 overflow-hidden relative"
          >
            <div className="absolute right-0 top-0 w-64 h-full bg-gradient-to-l from-emerald-500/10 to-transparent pointer-events-none"></div>
            <div data-dashboard-home-hero-copy="1" className="flex items-center gap-4 relative z-10">
              <div className="w-12 h-12 rounded-full border-2 border-emerald-500 p-1">
                <div className="w-full h-full bg-emerald-500 rounded-full flex items-center justify-center">
                  <i className="fa-solid fa-robot text-white text-xl"></i>
                </div>
              </div>
              <div>
                <h3 className="text-lg font-medium text-white mb-1">
                  <span className="text-emerald-400">Welcome to your dashboard:</span> {todayUpdateText}
                </h3>
                <p className="text-sm text-gray-400">Next: {continuationText}</p>
              </div>
            </div>
            <Link
              href={"/dashboard/projects#pack-workbench" as Route}
              prefetch={false}
              data-dashboard-home-hero-cta="1"
              className="btn btn-primary whitespace-nowrap relative z-10"
              data-analytics-event="dashboard_home_cta_clicked"
              data-analytics-cta="open_module_workbench"
              data-analytics-location="hero"
              data-analytics-destination="/dashboard/projects/#pack-workbench"
            >
              Start Recommended Work
            </Link>
          </div>

          {homeCards ? (
            <Suspense fallback={null}>
              <HomeCards cards={homeCards} />
            </Suspense>
          ) : null}

          {shouldShowFtue ? (
            <section className="glass-panel p-6 rounded-2xl mb-8 border border-white/10">
              <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-300/80">How this works</div>
                  <h2 className="mt-2 text-xl font-[Outfit] text-white">Your first week has one job: turn answers into visible proof.</h2>
                  <p className="mt-2 max-w-3xl text-sm text-gray-400">
                    Start in Projects, use Chat Tutor when you need help, check Activity to see what has been recorded, and publish your profile only when you are ready.
                  </p>
                </div>
              </div>
              <div className="mt-5 grid gap-4 md:grid-cols-4">
                {[
                  {
                    href: "/dashboard/projects#pack-workbench" as Route,
                    title: "1. Projects",
                    copy: "Complete the checklist and attach proof to the matching step.",
                    icon: "fa-folder-open",
                  },
                  {
                    href: "/dashboard/chat" as Route,
                    title: "2. Chat Tutor",
                    copy: "Ask for help when a step is unclear or you need a tighter draft.",
                    icon: "fa-comments",
                  },
                  {
                    href: "/dashboard/updates" as Route,
                    title: "3. Activity",
                    copy: "See badge unlocks, project progress, and shipped milestones in one feed.",
                    icon: "fa-clock-rotate-left",
                  },
                  {
                    href: "/dashboard/profile" as Route,
                    title: "4. Profile",
                    copy: "Launch your public profile only after you have proof you want employers to see.",
                    icon: "fa-user",
                  },
                ].map((entry) => (
                  <Link
                    key={entry.title}
                    href={entry.href}
                    prefetch={false}
                    className="rounded-2xl border border-white/10 bg-black/20 p-4 transition hover:bg-white/5"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-300">
                      <i className={`fa-solid ${entry.icon}`}></i>
                    </div>
                    <div className="mt-4 text-sm font-medium text-white">{entry.title}</div>
                    <p className="mt-2 text-xs leading-5 text-gray-400">{entry.copy}</p>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          <div data-dashboard-home-grid="1" className="grid lg:grid-cols-3 gap-8">
            <div data-dashboard-home-primary="1" className="lg:col-span-2 space-y-8">
              <section data-dashboard-home-section="projects">
                <div className="flex justify-between items-end mb-4">
                  <h2 className="text-lg font-[Outfit] font-medium text-white flex items-center gap-2">
                    <i className="fa-solid fa-folder-open text-amber-400"></i> Active Projects
                  </h2>
                  <Link
                    href="/dashboard/projects"
                    prefetch={false}
                    className="text-xs text-emerald-400 hover:text-emerald-300"
                    data-analytics-event="dashboard_home_cta_clicked"
                    data-analytics-cta="view_all_projects"
                    data-analytics-location="projects_header"
                    data-analytics-destination="/dashboard/projects/"
                  >
                    View All
                  </Link>
                </div>
                <div data-dashboard-home-card-grid="1" className="grid sm:grid-cols-2 gap-4">
                  <Link
                    href="/dashboard/projects"
                    prefetch={false}
                    data-dashboard-home-card="1"
                    className="glass p-5 rounded-xl hover:bg-white/5 border border-white/10 hover:border-emerald-500/40 transition group cursor-pointer block"
                    data-analytics-event="dashboard_home_cta_clicked"
                    data-analytics-cta="open_active_projects"
                    data-analytics-location="projects_card"
                    data-analytics-destination="/dashboard/projects/"
                  >
                    <div className="flex justify-between items-start mb-4">
                      <div className="w-10 h-10 rounded bg-blue-500/20 text-blue-400 flex items-center justify-center text-lg">
                        <i className="fa-solid fa-layer-group"></i>
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-500 px-2 py-1 rounded">
                        {activeProject
                          ? activeProject.state === "building" ? "In Progress" : "Planned"
                          : "Planned"}
                      </span>
                    </div>
                    <h3 className="font-medium text-white mb-1 group-hover:text-emerald-400 transition-colors">
                      {activeCard.title}
                    </h3>
                    <p className="text-xs text-gray-400 mb-4 line-clamp-2">
                      {summarize(activeCard.description, "Start this module to build LLM fundamentals and ship your first practical artifact.", 120)}
                    </p>
                    <div className="w-full bg-black/40 h-1.5 rounded-full">
                      <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${activeProgressPct}%` }}></div>
                    </div>
                  </Link>
                  <Link
                    href="/dashboard/projects"
                    prefetch={false}
                    data-dashboard-home-card="1"
                    className="glass p-5 rounded-xl hover:bg-white/5 border border-emerald-500/30 bg-emerald-500/5 transition group cursor-pointer block relative overflow-hidden"
                    data-analytics-event="dashboard_home_cta_clicked"
                    data-analytics-cta={completedProject ? "open_latest_proof" : "open_recommended_pack"}
                    data-analytics-location="proof_card"
                    data-analytics-destination="/dashboard/projects/"
                  >
                    <div className="flex justify-between items-start mb-4 relative z-10">
                      <div className="w-10 h-10 rounded bg-teal-500/20 text-teal-400 flex items-center justify-center text-lg">
                        <i className="fa-solid fa-award"></i>
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2 py-1 rounded">
                        {completedProject ? "Completed" : "Start here"}
                      </span>
                    </div>
                    <h3 className="font-medium text-white mb-1 relative z-10">
                      {completedProject?.title || (topRecommendation ? `Module: ${topRecommendation.title}` : "Starter AI Pack")}
                    </h3>
                    <p className="text-xs text-gray-400 mb-4 line-clamp-2 relative z-10">
                      {summarize(
                        completedProject?.description || topRecommendation?.summary,
                        "Start your recommended pack first. Completed proof will appear after your first shipped outcome.",
                        120,
                      )}
                    </p>
                    <div className="text-xs text-emerald-400 flex items-center gap-1 font-medium mt-auto relative z-10">
                      <i className="fa-solid fa-award"></i> {completedProject ? "Proof published" : "Recommended pack ready"}
                    </div>
                  </Link>
                </div>
              </section>

              <section data-dashboard-home-section="skills">
                <h2 className="text-lg font-[Outfit] font-medium text-white mb-4 flex items-center gap-2">
                  <i className="fa-solid fa-layer-group text-teal-400"></i> {hasVerifiedSkills ? "Verified Skill Stack" : "Starter Skill Plan"}
                </h2>
                <div data-dashboard-home-skills="1" className="glass p-6 rounded-xl flex flex-wrap gap-2">
                  {skills.map((skill) => (
                    <div
                      key={skill.label}
                      className={
                        skill.accent
                          ? "flex border border-emerald-500/30 bg-emerald-500/10 rounded-full items-center px-3 py-1.5"
                          : "flex border border-white/10 bg-white/5 rounded-full items-center px-3 py-1.5"
                      }
                    >
                      <span className={skill.accent ? "text-xs font-medium text-emerald-400" : "text-xs text-gray-300"}>
                        {skill.label}{skill.suffix}
                      </span>
                    </div>
                  ))}
                  <div className="flex border border-white/5 border-dashed bg-transparent rounded-full items-center px-3 py-1.5">
                    <span className="text-xs text-gray-500">
                      <i className="fa-solid fa-compass mr-1"></i> Keep building to verify your first skill
                    </span>
                  </div>
                </div>
              </section>

              <section data-dashboard-home-section="gamification">
                <h2 className="text-lg font-[Outfit] font-medium text-white mb-4 flex items-center gap-2">
                  <i className="fa-solid fa-award text-amber-400"></i> Progress And Unlocks
                </h2>
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="glass p-5 rounded-xl border border-amber-500/20 bg-amber-500/5">
                    <div className="flex items-start justify-between gap-3 mb-4">
                      <div>
                        <p className="text-xs uppercase tracking-[0.2em] text-amber-300/80">Current level</p>
                        <h3 className="text-white font-medium mt-1">{gamification?.levelLabel ?? state.sidebarLevel.label}</h3>
                        <p className="text-xs text-gray-400 mt-1">{gamification?.levelSubtitle ?? state.sidebarLevel.subtitle}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs uppercase tracking-[0.2em] text-gray-500">XP</p>
                        <p className="text-xl font-[Outfit] text-white">{gamification?.xpTotal ?? state.sidebarLevel.xpTotal}</p>
                        {gamification?.xpBreakdown ? (
                          <p className="text-[10px] text-gray-500 mt-0.5 whitespace-nowrap">
                            {gamification.xpBreakdown.achievements} achievements · {gamification.xpBreakdown.activity} actions &amp; sessions
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <div className="w-full bg-black/40 h-1.5 rounded-full">
                      <div
                        className="bg-gradient-to-r from-amber-400 to-emerald-400 h-full rounded-full"
                        style={{ width: `${gamification?.levelProgressPct ?? state.sidebarLevel.progressPct}%` }}
                      ></div>
                    </div>
                    <p className="text-xs text-gray-400 mt-3">
                      {(gamification?.primaryTrackName ?? "Current track")} track. {gamification?.levelProgressText ?? state.sidebarLevel.progressText}
                    </p>
                  </div>

                  <div className="glass p-5 rounded-xl border border-white/10">
                    <p className="text-xs uppercase tracking-[0.2em] text-emerald-300/80 mb-3">Unlocked badges</p>
                    <div className="flex flex-wrap gap-2 mb-4">
                      {unlockedBadges.length ? unlockedBadges.map((badge) => (
                        <span
                          key={badge.key}
                          className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300"
                        >
                          <i className="fa-solid fa-shield"></i> {badge.title}
                        </span>
                      )) : (
                        <span className="text-xs text-gray-400">
                          {unlockedAchievements.length
                            ? "No badges yet — badges unlock at bigger milestones. Your achievements below already earn XP."
                            : "Finish the assessment and start your first pack to unlock your first badge."}
                        </span>
                      )}
                    </div>
                    <div className="space-y-2">
                      {(unlockedAchievements.length ? unlockedAchievements : gamification?.achievements.slice(0, 2) ?? []).map((achievement) => (
                        <div
                          key={achievement.key}
                          className={
                            achievement.unlocked
                              ? "rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2"
                              : "rounded-lg border border-white/10 bg-white/5 px-3 py-2"
                          }
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className={achievement.unlocked ? "text-sm text-white" : "text-sm text-gray-300"}>{achievement.title}</span>
                            <span className={achievement.unlocked ? "text-[11px] text-amber-300" : "text-[11px] text-gray-500"}>
                              +{achievement.xp} XP
                            </span>
                          </div>
                          <p className="text-xs text-gray-400 mt-1">{achievement.description}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            </div>

            <div data-dashboard-home-secondary="1" className="space-y-8">
              <section data-dashboard-home-section="social">
                <div className="flex justify-between items-end mb-4">
                  <h2 className="text-lg font-[Outfit] font-medium text-white flex items-center gap-2">
                    <i className="fa-brands fa-linkedin text-[#0077b5]"></i> Social Drafts
                  </h2>
                </div>
                <div data-dashboard-home-preview-card="social" className="glass border border-[#0077b5]/30 bg-gradient-to-b from-[#0077b5]/10 to-transparent p-5 rounded-xl">
                  <p className="text-xs text-[#c6def7] mb-3">
                    Use this tab to grab ready-to-edit posts that summarize your work in first person.
                  </p>
                  <div className="flex items-center gap-2 mb-3">
                    <span className="runtime-loader-spinner runtime-loader-spinner-sm"></span>
                    <span className="text-xs font-medium text-[#0077b5] uppercase tracking-wider">Today&apos;s draft</span>
                  </div>
                  <p
                    data-dashboard-home-social-quote="1"
                    className="text-sm text-gray-300 mb-4 italic border-l-2 border-[#0077b5] pl-3 py-1 bg-black/20 rounded-r"
                  >
                    &quot;Preparing a first-person draft from your active project context.&quot;
                  </p>
                  <Link
                    href="/dashboard/social"
                    prefetch={false}
                    data-dashboard-home-social-cta="1"
                    className="btn bg-[#0077b5] hover:bg-[#005582] text-white w-full py-2 text-sm"
                    data-analytics-event="dashboard_home_cta_clicked"
                    data-analytics-cta="open_social_drafts"
                    data-analytics-location="social_card"
                    data-analytics-destination="/dashboard/social/"
                  >
                    Open Social Drafts
                  </Link>
                </div>
              </section>

              <section data-home-ai-news="1" data-dashboard-home-section="news">
                <div className="flex justify-between items-end mb-4">
                  <h2 className="text-lg font-[Outfit] font-medium text-white flex items-center gap-2">
                    <i className="fa-solid fa-newspaper text-sky-400"></i> AI News
                  </h2>
                  <Link
                    href="/dashboard/ai-news"
                    prefetch={false}
                    className="text-xs text-sky-300 hover:text-sky-200"
                    data-analytics-event="dashboard_home_cta_clicked"
                    data-analytics-cta="view_all_ai_news"
                    data-analytics-location="ai_news_header"
                    data-analytics-destination="/dashboard/ai-news/"
                  >
                    View all
                  </Link>
                </div>
                <div data-dashboard-home-news-list="1" className="space-y-3">
                  <Link
                    href="/dashboard/ai-news"
                    prefetch={false}
                    data-dashboard-home-news-card="1"
                    className="block glass p-4 rounded-xl border border-sky-500/20 bg-sky-500/5 hover:bg-white/5 transition flex gap-3"
                    data-analytics-event="dashboard_home_cta_clicked"
                    data-analytics-cta="open_ai_news"
                    data-analytics-location="ai_news_card"
                    data-analytics-destination="/dashboard/ai-news/"
                  >
                    <div className="w-8 h-8 rounded shrink-0 bg-sky-500/20 flex items-center justify-center text-sky-400">
                      <span className="runtime-loader-spinner runtime-loader-spinner-sm"></span>
                    </div>
                    <div>
                      <h4 className="font-medium text-white text-sm mb-0.5">Preparing AI News</h4>
                      <p className="text-xs text-gray-400 line-clamp-2">Here are relevant AI news stories so you can stay current on what impacts your role.</p>
                    </div>
                  </Link>
                  <Link
                    href="/dashboard/ai-news"
                    prefetch={false}
                    data-dashboard-home-news-card="1"
                    className="block glass p-4 rounded-xl border border-sky-500/20 bg-sky-500/5 hover:bg-white/5 transition flex gap-3"
                    data-analytics-event="dashboard_home_cta_clicked"
                    data-analytics-cta="open_ai_news_cache_warm"
                    data-analytics-location="ai_news_card"
                    data-analytics-destination="/dashboard/ai-news/"
                  >
                    <div className="w-8 h-8 rounded shrink-0 bg-sky-500/20 flex items-center justify-center text-sky-400">
                      <i className="fa-solid fa-wave-square text-xs"></i>
                    </div>
                    <div>
                      <h4 className="font-medium text-white text-sm mb-0.5">Session cache warming</h4>
                      <p className="text-xs text-gray-400 line-clamp-2">The feed is prepared in the background so the AI News tab opens warm.</p>
                    </div>
                  </Link>
                </div>
              </section>
            </div>
          </div>
          </div>
        </div>
      </DashboardShell>
    </>
  );
}
