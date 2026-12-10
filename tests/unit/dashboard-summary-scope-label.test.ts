import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, test, vi } from "vitest";

/**
 * The dashboard bootstrap's summaryScope tells gemini-runtime.js whether a
 * page may reuse the summary: Home accepts any "full" summary for 30 s and
 * shows its dailyUpdate in the hero. A "full" label must therefore always
 * come with the daily update (Updates used to send full + dailyUpdate: null).
 */

const { mockGetAuthSeed, mockRuntimeGetBillingAccessState, mockRuntimeGetDashboardSummary } = vi.hoisted(() => ({
  mockGetAuthSeed: vi.fn(),
  mockRuntimeGetBillingAccessState: vi.fn(),
  mockRuntimeGetDashboardSummary: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ getAuthSeed: mockGetAuthSeed }));
vi.mock("@/lib/admin-access", () => ({ isAdminEmail: () => false }));
vi.mock("@/lib/runtime", () => ({
  runtimeGetBillingAccessState: mockRuntimeGetBillingAccessState,
  runtimeGetDashboardSummary: mockRuntimeGetDashboardSummary,
  runtimeClaimOnboardingSession: vi.fn(),
}));
vi.mock("@/lib/stripe-server", () => ({ syncBillingFromCheckoutSession: vi.fn() }));
vi.mock("@/lib/course", () => ({
  buildCourseForLearnerFromSignals: vi.fn(() => null),
  loadCourseForLearner: vi.fn(async () => null),
  loadCourseSignalsForLearner: vi.fn(async () => null),
}));

import { buildDashboardRuntimeBootstrap, getDashboardServerState } from "../../apps/web/app/dashboard/_lib";

describe("dashboard bootstrap summaryScope is truthful about the daily update (finding 4)", () => {
  beforeEach(() => {
    mockRuntimeGetDashboardSummary.mockReset();
    mockGetAuthSeed.mockResolvedValue({
      userId: "user_scope_label",
      name: "Scope Learner",
      email: "scope@example.com",
      avatarUrl: null,
      handleBase: "scope-learner",
    });
    mockRuntimeGetBillingAccessState.mockResolvedValue({
      subscription: null,
      status: "active",
      accessAllowed: true,
      profile: null,
    });
    mockRuntimeGetDashboardSummary.mockImplementation(async (_userId, _seed, opts) => ({
      user: { id: "prof_scope", name: "Scope Learner", published: false },
      projects: [],
      pendingJobs: [],
      latestEvents: [],
      moduleRecommendations: [],
      dailyUpdate: opts?.includeDailyUpdate ? { id: "daily_1", subject: "Today" } : null,
      gamification: { xpTotal: 0, level: 1 },
    }));
  });

  test("the Updates page's options (full, no pending jobs) read the daily update and label the bootstrap full", async () => {
    const state = await getDashboardServerState({ includePendingJobs: false });
    expect(mockRuntimeGetDashboardSummary).toHaveBeenCalledTimes(1);
    expect(mockRuntimeGetDashboardSummary.mock.calls[0][2]).toMatchObject({ scope: "full", includeDailyUpdate: true });
    const bootstrap = buildDashboardRuntimeBootstrap(state);
    expect(bootstrap?.summaryScope).toBe("full");
    expect(bootstrap?.summary?.dailyUpdate).not.toBeNull();
  });

  test("a lean state is labelled lean, so Home refuses it", async () => {
    const state = await getDashboardServerState({ summaryScope: "lean" });
    expect(mockRuntimeGetDashboardSummary.mock.calls[0][2]).toMatchObject({ scope: "lean", includeDailyUpdate: false });
    expect(buildDashboardRuntimeBootstrap(state)?.summaryScope).toBe("lean");
  });

  test("the Updates page no longer opts out of the daily update", () => {
    const page = readFileSync(path.resolve(process.cwd(), "apps/web/app/dashboard/updates/page.tsx"), "utf8");
    expect(page).not.toContain("includeDailyUpdate");
  });
});
