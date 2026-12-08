import { cookies } from "next/headers";
import { getAuthSeed } from "@/lib/auth";
import { isAdminEmail } from "@/lib/admin-access";
import { ATTRIBUTION_COOKIE_KEY, parseAttributionCookieValue } from "@/lib/attribution";
import { linkAnonymousAssessmentsToProfile } from "@/lib/anonymous-assessment";
import { linkCareerMapsForLearner, readCareerMapCookieToken } from "@/lib/career-map-linking";
import {
  runtimeClaimOnboardingSession,
  runtimeGetBillingAccessState,
  runtimeGetDashboardSummary,
} from "@/lib/runtime";
import { syncBillingFromCheckoutSession } from "@/lib/stripe-server";
import { loadCourseForLearner } from "@/lib/course";
import { courseSidebarLevel, type CourseView } from "@/lib/course-model";
import type {
  BillingSubscription,
  BillingSubscriptionStatus,
  DashboardSummary,
  Project,
  UserProfile,
} from "@aitutor/shared";

export type DashboardRuntimeBootstrap = {
  auth: {
    userId: string;
    name: string | null;
    email: string | null;
    avatarUrl: string | null;
  };
  summary: DashboardSummary | null;
};

export type DashboardServerState = {
  seed: Awaited<ReturnType<typeof getAuthSeed>>;
  billing: {
    subscription: BillingSubscription | null;
    status: BillingSubscriptionStatus;
    accessAllowed: boolean;
  };
  summary: DashboardSummary | null;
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
  const cookieAcquisition = seed?.userId ? await readDashboardCookieAttribution() : undefined;
  const onboardingSessionId = options?.onboardingSessionId?.trim();
  if (seed?.userId && onboardingSessionId) {
    try {
      await runtimeClaimOnboardingSession({
        sessionId: onboardingSessionId,
        authUserId: seed.userId,
        seed: {
          name: seed.name,
          email: seed.email ?? null,
          handleBase: seed.handleBase,
          avatarUrl: seed.avatarUrl ?? null,
        },
      });
    } catch (error) {
      console.warn(
        "[onboarding] dashboard session claim failed",
        error instanceof Error ? error.message : "unknown",
      );
    }
  }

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

  // Attach any anonymous assessments taken before sign-up (matched on email).
  // Idempotent: only unlinked assessment rows are claimed.
  if (billing.profile?.id && seed?.email) {
    try {
      await linkAnonymousAssessmentsToProfile({
        learnerProfileId: billing.profile.id,
        email: seed.email,
      });
    } catch (error) {
      console.warn(
        "[assessment] anonymous assessment link failed",
        error instanceof Error ? error.message : "unknown",
      );
    }
  }

  // Attach career maps drawn before sign-up (the map cookie, plus maps saved
  // with the same email). Never throws; memoised so repeat loads stay cheap.
  if (billing.profile?.id) {
    try {
      await linkCareerMapsForLearner({
        learnerProfileId: billing.profile.id,
        email: seed?.email ?? null,
        cookieToken: await readCareerMapCookieToken(),
      });
    } catch (error) {
      console.warn("[career-map] map link failed", error instanceof Error ? error.message : "unknown");
    }
  }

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

export async function getDashboardBillingGateState(options?: {
  checkoutSessionId?: string | null;
  onboardingSessionId?: string | null;
}) {
  const seed = await getAuthSeed();
  return getDashboardBillingState(seed, options);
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
  };
}

export async function getDashboardServerState(options?: {
  checkoutSessionId?: string | null;
  onboardingSessionId?: string | null;
}): Promise<DashboardServerState> {
  const seed = await getAuthSeed();
  const billingState = await getDashboardBillingState(seed, options);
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

  const summary = await runtimeGetDashboardSummary(seed.userId, {
    name: seed.name,
    handleBase: seed.handleBase,
    avatarUrl: seed.avatarUrl ?? null,
    email: seed.email ?? null,
  });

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
    ? await loadCourseForLearner({ user, projects }).catch((error) => {
        console.warn("[dashboard] course load failed", error instanceof Error ? error.message : error);
        return null;
      })
    : null;
  // The course level is the learner's level; XP stays as the total.
  const courseLevel = course ? courseSidebarLevel(course) : null;

  return {
    seed,
    billing,
    summary,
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
