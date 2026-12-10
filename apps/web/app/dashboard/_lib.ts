import { cache } from "react";
import { cookies } from "next/headers";
import { getAuthSeed } from "@/lib/auth";
import { isAdminEmail } from "@/lib/admin-access";
import { ATTRIBUTION_COOKIE_KEY, parseAttributionCookieValue } from "@/lib/attribution";
import { linkAnonymousAssessmentsToProfile } from "@/lib/anonymous-assessment";
import { linkCareerMapsForLearner, readCareerMapCookieToken, readCareerMapOwnerCookie } from "@/lib/career-map-linking";
import {
  runtimeClaimOnboardingSession,
  runtimeGetBillingAccessState,
  runtimeGetDashboardSummary,
} from "@/lib/runtime";
import { syncBillingFromCheckoutSession } from "@/lib/stripe-server";
import { buildCourseForLearnerFromSignals, loadCourseForLearner, loadCourseSignalsForLearner } from "@/lib/course";
import { courseSidebarLevel, type CourseView } from "@/lib/course-model";
import type {
  BillingPlanType,
  BillingSubscription,
  BillingSubscriptionStatus,
  DashboardSummary,
  Project,
  UserProfile,
} from "@aitutor/shared";

export type DashboardSummaryScope = "full" | "lean";

export type DashboardRuntimeBootstrap = {
  auth: {
    userId: string;
    name: string | null;
    email: string | null;
    avatarUrl: string | null;
  };
  summary: DashboardSummary | null;
  /** Server render timestamp (epoch ms) used to prevent stale Router Cache / BFCache payloads from poisoning the client cache. */
  generatedAt: number;
  /** "lean" when pending jobs, latest events and the daily update were left out for a page that does not display them. Gamification is identical in both scopes. */
  summaryScope?: DashboardSummaryScope;
  billing?: {
    planType: BillingPlanType | null;
    status: BillingSubscriptionStatus;
    passExpiresAt: string | null;
  } | null;
};

export type DashboardServerState = {
  seed: Awaited<ReturnType<typeof getAuthSeed>>;
  billing: {
    subscription: BillingSubscription | null;
    status: BillingSubscriptionStatus;
    accessAllowed: boolean;
  };
  summary: DashboardSummary | null;
  summaryScope: DashboardSummaryScope;
  /** Epoch ms stamped before any data read, so a render that started before a save never looks newer than it. */
  generatedAt: number;
  user: UserProfile | null;
  activeProject: Project | null;
  completedProject: Project | null;
  /** The learner's course (null without billing access or a profile). */
  course: CourseView | null;
  sidebarLevel: {
    level: number;
    label: string;
    subtitle: string;
    progressPct: number;
    progressText: string;
    xpTotal: number;
    /** Where the level comes from: the course, or the XP fallback. */
    source: "course" | "xp";
  };
  publicProfileUrl: string | null;
  greeting: string;
  isAdmin: boolean;
  operatorToolsUrl: string | null;
};

/**
 * One log line per dashboard render with where the server time went, so tab
 * speed can be read from the runtime logs. Carries durations only.
 */
function logDashboardTiming(timing: Record<string, number>) {
  try {
    console.info(`[perf] dashboard-state ${JSON.stringify(timing)}`);
  } catch {
    // Logging never affects the page.
  }
}

function greetingForServerTime(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 18) return "Good afternoon";
  return "Good evening";
}

async function readDashboardCookieAttribution() {
  try {
    const store = await cookies();
    return parseAttributionCookieValue(store.get(ATTRIBUTION_COOKIE_KEY)?.value) ?? undefined;
  } catch {
    return undefined;
  }
}

async function getDashboardBillingState(
  seed: Awaited<ReturnType<typeof getAuthSeed>>,
  options?: { checkoutSessionId?: string | null; onboardingSessionId?: string | null },
) {
  const onboardingSessionId = options?.onboardingSessionId?.trim() || "";
  const claimSeed = seed?.userId && onboardingSessionId ? seed : null;
  // The attribution cookie read and the onboarding claim are independent;
  // both finish before the billing state is loaded.
  const [cookieAcquisition] = await Promise.all([
    seed?.userId ? readDashboardCookieAttribution() : Promise.resolve(undefined),
    claimSeed
      ? (async () => {
          try {
            await runtimeClaimOnboardingSession({
              sessionId: onboardingSessionId,
              authUserId: claimSeed.userId,
              seed: {
                name: claimSeed.name,
                email: claimSeed.email ?? null,
                handleBase: claimSeed.handleBase,
                avatarUrl: claimSeed.avatarUrl ?? null,
              },
            });
          } catch (error) {
            console.warn(
              "[onboarding] dashboard session claim failed",
              error instanceof Error ? error.message : "unknown",
            );
          }
        })()
      : Promise.resolve(),
  ]);

  const billingStartedAt = Date.now();
  const billing = await runtimeGetBillingAccessState({
    userId: seed?.userId ?? null,
    seed: seed
      ? {
          name: seed.name,
          email: seed.email ?? null,
          avatarUrl: seed.avatarUrl ?? null,
          handleBase: seed.handleBase,
          acquisition: cookieAcquisition,
        }
      : undefined,
  });

  const linkStartedAt = Date.now();
  const learnerProfileId = billing.profile?.id;
  const assessmentEmail = seed?.email ?? null;
  // The two links are independent and each is failure-isolated, so they run
  // side by side. Both finish before this returns, so anything loaded after
  // the billing state (the Home "Your route" card included) sees the linked
  // map and assessments.
  await Promise.all([
    // Attach any anonymous assessments taken before sign-up (matched on email).
    // Idempotent: only unlinked assessment rows are claimed.
    learnerProfileId && assessmentEmail
      ? (async () => {
          try {
            await linkAnonymousAssessmentsToProfile({
              learnerProfileId,
              email: assessmentEmail,
            });
          } catch (error) {
            console.warn(
              "[assessment] anonymous assessment link failed",
              error instanceof Error ? error.message : "unknown",
            );
          }
        })()
      : Promise.resolve(),
    // Attach career maps drawn before sign-up (the map cookie, plus maps saved
    // with the same email). Never throws; memoised so repeat loads stay cheap.
    learnerProfileId
      ? (async () => {
          try {
            const [cookieToken, ownerKey] = await Promise.all([readCareerMapCookieToken(), readCareerMapOwnerCookie()]);
            await linkCareerMapsForLearner({
              learnerProfileId,
              email: seed?.email ?? null,
              cookieToken,
              ownerKey,
            });
          } catch (error) {
            console.warn("[career-map] map link failed", error instanceof Error ? error.message : "unknown");
          }
        })()
      : Promise.resolve(),
  ]);

  const billingMs = Date.now() - billingStartedAt;
  logDashboardTiming({ billingProfileMs: linkStartedAt - billingStartedAt, linkMs: Date.now() - linkStartedAt, billingMs });

  const checkoutSessionId = options?.checkoutSessionId?.trim();
  if (checkoutSessionId && billing.profile) {
    try {
      await syncBillingFromCheckoutSession({
        userId: billing.profile.id,
        sessionId: checkoutSessionId,
      });
    } catch (error) {
      console.warn("[billing] dashboard checkout sync failed", error instanceof Error ? error.message : "unknown");
    }

    return runtimeGetBillingAccessState({
      userId: seed?.userId ?? null,
      seed: seed
        ? {
            name: seed.name,
            email: seed.email ?? null,
            avatarUrl: seed.avatarUrl ?? null,
            handleBase: seed.handleBase,
          }
        : undefined,
    });
  }

  return billing;
}

/**
 * Request-scoped caches. The dashboard layout and the page render in the same
 * request and both need the signed-in seed (a Clerk user lookup) and the
 * billing state (profile upsert, subscription read, map/assessment linking).
 * React's `cache` runs each once per request and shares the result, instead
 * of the layout and the page each doing the whole chain. Keys are primitives
 * so equal options hit the same entry.
 */
/**
 * The dashboard prefetches every tab at once, so one learner can start about
 * nine summary reads in the same moment (live 2026-12-09: each ~2s). Calls for
 * the same learner that overlap share one read. Nothing is kept once it
 * settles, so the next request always reads fresh data.
 */
const summaryInFlight = new Map<string, ReturnType<typeof runtimeGetDashboardSummary>>();

function getSharedDashboardSummary(...args: Parameters<typeof runtimeGetDashboardSummary>) {
  const userId = args[0];
  const opts = args[2];
  const scope: DashboardSummaryScope = opts?.scope === "lean" ? "lean" : "full";
  const includePendingJobs = opts?.includePendingJobs ?? scope === "full";
  const includeDailyUpdate = opts?.includeDailyUpdate ?? scope === "full";
  const key = `${userId}:${scope}:${includePendingJobs ? "1" : "0"}:${includeDailyUpdate ? "1" : "0"}`;
  const pending = summaryInFlight.get(key) ?? (scope === "lean" ? summaryInFlight.get(`${userId}:full:1:1`) : undefined);
  if (pending) return pending;
  const read = runtimeGetDashboardSummary(...args).finally(() => {
    if (summaryInFlight.get(key) === read) summaryInFlight.delete(key);
  });
  summaryInFlight.set(key, read);
  return read;
}

const getRequestAuthSeed = cache(async () => {
  const startedAt = Date.now();
  const seed = await getAuthSeed();
  logDashboardTiming({ seedMs: Date.now() - startedAt });
  return seed;
});

const getRequestBillingState = cache(async (checkoutSessionId: string, onboardingSessionId: string) => {
  const seed = await getRequestAuthSeed();
  return getDashboardBillingState(seed, { checkoutSessionId, onboardingSessionId });
});

export async function getDashboardBillingGateState(options?: {
  checkoutSessionId?: string | null;
  onboardingSessionId?: string | null;
}) {
  return getRequestBillingState(
    options?.checkoutSessionId?.trim() ?? "",
    options?.onboardingSessionId?.trim() ?? "",
  );
}

export function buildDashboardRuntimeBootstrap(state: DashboardServerState): DashboardRuntimeBootstrap | null {
  const userId = state.seed?.userId?.trim();
  if (!userId) return null;

  return {
    auth: {
      userId,
      name: state.seed?.name ?? state.user?.name ?? null,
      email: state.seed?.email ?? state.user?.contactEmail ?? null,
      avatarUrl: state.seed?.avatarUrl ?? state.user?.avatarUrl ?? null,
    },
    summary: state.summary,
    generatedAt: state.generatedAt,
    summaryScope: state.summaryScope,
    billing: state.billing.subscription
      ? {
          planType: state.billing.subscription.planType ?? "subscription",
          status: state.billing.status,
          passExpiresAt: state.billing.subscription.passExpiresAt ?? null,
        }
      : null,
  };
}

export async function getDashboardServerState(options?: {
  checkoutSessionId?: string | null;
  onboardingSessionId?: string | null;
  /** "lean" skips the agent_jobs and daily_update_emails reads and returns no latestEvents, for pages that do not show them. Gamification is identical in both scopes. */
  summaryScope?: DashboardSummaryScope;
  includePendingJobs?: boolean;
}): Promise<DashboardServerState> {
  const summaryScope: DashboardSummaryScope = options?.summaryScope ?? "full";
  const includePendingJobs = options?.includePendingJobs ?? false;
  // The bootstrap labels this state with summaryScope, and the client accepts
  // a "full" summary for Home, which shows today's daily update. So a full
  // summary always carries the daily update; only "lean" leaves it out.
  const includeDailyUpdate = summaryScope === "full";
  const stateStartedAt = Date.now();
  const [seed, billingState] = await Promise.all([
    getRequestAuthSeed(),
    getDashboardBillingGateState(options),
  ]);
  const gateDoneAt = Date.now();
  const billing = {
    subscription: billingState.subscription,
    status: billingState.status,
    accessAllowed: billingState.accessAllowed,
  };
  if (!seed?.userId) {
    return {
      seed,
      billing,
      summary: null,
      summaryScope,
      generatedAt: stateStartedAt,
      user: null,
      activeProject: null,
      completedProject: null,
      course: null,
      sidebarLevel: {
        level: 1,
        label: "Level 1",
        subtitle: "Starter Builder",
        progressPct: 20,
        progressText: "Start building to level up",
        xpTotal: 0,
        source: "xp",
      },
      publicProfileUrl: null,
      greeting: `${greetingForServerTime()}, there 👋`,
      isAdmin: false,
      operatorToolsUrl: null,
    };
  }

  const billingUser = billingState.profile;
  const fallbackDisplayName = billingUser?.name?.trim() || seed.name?.trim() || "Learner";
  const fallbackFirstName = fallbackDisplayName.split(" ")[0] || fallbackDisplayName;

  if (!billing.accessAllowed) {
    return {
      seed,
      billing,
      summary: null,
      summaryScope,
      generatedAt: stateStartedAt,
      user: billingUser,
      activeProject: null,
      completedProject: null,
      course: null,
      sidebarLevel: {
        level: 1,
        label: "Level 1",
        subtitle: "Starter Builder",
        progressPct: 20,
        progressText: "Start building to level up",
        xpTotal: 0,
        source: "xp",
      },
      publicProfileUrl: billingUser?.published && billingUser.handle ? `/u/${billingUser.handle}/` : null,
      greeting: `${greetingForServerTime()}, ${fallbackFirstName} 👋`,
      isAdmin: isAdminEmail(seed.email),
      operatorToolsUrl: isAdminEmail(seed.email) ? "/dashboard/admin/signups" : null,
    };
  }

  const tSummary = Date.now();
  const courseSignalsPromise = billingUser?.id
    ? loadCourseSignalsForLearner({
        learnerProfileId: billingUser.id,
        published: Boolean(billingUser.published),
      }).catch((error) => {
        console.warn("[dashboard] course signals load failed", error instanceof Error ? error.message : error);
        return null;
      })
    : Promise.resolve(null);

  const [summary, preloadedCourseSignals] = await Promise.all([
    getSharedDashboardSummary(
      seed.userId,
      {
        name: seed.name,
        handleBase: seed.handleBase,
        avatarUrl: seed.avatarUrl ?? null,
        email: seed.email ?? null,
      },
      {
        profile: billingUser,
        scope: summaryScope,
        includePendingJobs,
        includeDailyUpdate,
      },
    ),
    courseSignalsPromise,
  ]);
  const summaryMs = Date.now() - tSummary;

  const user = summary?.user ?? billingUser ?? null;
  const projects = summary?.projects ?? [];
  // The open project touched most recently is the active one (starting a
  // course module touches its project). Ties keep the newest-first order.
  const openProjects = projects.filter(
    (project) => project.state === "building" || project.state === "planned" || project.state === "idea",
  );
  const activeProject =
    openProjects.reduce<Project | null>(
      (best, project) =>
        !best || Date.parse(project.updatedAt || "") > Date.parse(best.updatedAt || "") ? project : best,
      null,
    ) ?? null;
  const completedProject =
    projects.find((project) => project.state === "built" || project.state === "showcased") ??
    null;
  const displayName = user?.name?.trim() || fallbackDisplayName;
  const firstName = displayName.split(" ")[0] || displayName;
  const gamification = summary?.gamification;
  const course = user
    ? preloadedCourseSignals && billingUser?.id === user.id && Boolean(billingUser.published) === Boolean(user.published)
      ? buildCourseForLearnerFromSignals({ signals: preloadedCourseSignals, user, projects })
      : await loadCourseForLearner({ user, projects }).catch((error) => {
          console.warn("[dashboard] course load failed", error instanceof Error ? error.message : error);
          return null;
        })
    : null;
  // The course level is the learner's level; XP stays as the total.
  const courseLevel = course ? courseSidebarLevel(course) : null;
  logDashboardTiming({
    gateMs: gateDoneAt - stateStartedAt,
    summaryMs,
    courseMs: Date.now() - tSummary - summaryMs,
    totalMs: Date.now() - stateStartedAt,
  });

  return {
    seed,
    billing,
    summary,
    summaryScope,
    generatedAt: stateStartedAt,
    user,
    activeProject,
    completedProject,
    course,
    sidebarLevel: courseLevel
      ? { ...courseLevel, xpTotal: gamification?.xpTotal ?? 0, source: "course" as const }
      : {
          level: gamification?.level ?? 1,
          label: gamification?.levelLabel ?? "Level 1",
          subtitle: gamification?.levelSubtitle ?? "Starter Builder",
          progressPct: gamification?.levelProgressPct ?? 20,
          progressText: gamification?.levelProgressText ?? "Start building to level up",
          xpTotal: gamification?.xpTotal ?? 0,
          source: "xp" as const,
        },
    publicProfileUrl: user?.published && user?.handle ? `/u/${user.handle}/` : null,
    greeting: `${greetingForServerTime()}, ${firstName} 👋`,
    isAdmin: isAdminEmail(seed.email),
    operatorToolsUrl: isAdminEmail(seed.email) ? "/dashboard/admin/signups" : null,
  };
}
