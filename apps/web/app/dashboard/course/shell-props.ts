import { resolveLearnerRoleLabel } from "@aitutor/shared";
import { buildDashboardRuntimeBootstrap, type DashboardServerState } from "@/app/dashboard/_lib";

/** Shared DashboardShell props for the course pages. */
export function courseShellProps(state: DashboardServerState) {
  const user = state.user;
  return {
    operatorToolsHref: state.operatorToolsUrl,
    runtimeBootstrap: buildDashboardRuntimeBootstrap(state),
    initialUser: {
      name: user?.name ?? state.seed?.name ?? "Learner",
      headline: resolveLearnerRoleLabel({ headline: user?.headline, careerPathId: user?.careerPathId }),
      avatarUrl: user?.avatarUrl ?? state.seed?.avatarUrl ?? null,
      publicProfileUrl: state.publicProfileUrl,
      levelLabel: state.sidebarLevel.label,
      levelSubtitle: state.sidebarLevel.subtitle,
      levelProgressPct: state.sidebarLevel.progressPct,
      levelProgressText: state.sidebarLevel.progressText,
      levelSource: state.sidebarLevel.source,
    },
  };
}
