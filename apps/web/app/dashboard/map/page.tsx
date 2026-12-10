import { resolveLearnerRoleLabel } from "@aitutor/shared";
import { DashboardShell } from "@/components/dashboard-runtime-shell";
import { buildDashboardRuntimeBootstrap, getDashboardBillingGateState, getDashboardServerState } from "@/app/dashboard/_lib";
import { RouteCareerMapEmpty, RouteCareerMapUnavailable, RouteCareerMapView } from "@/components/dashboard/route-career-map-view";
import { loadLearnerCareerMap, loadProofStatuses } from "@/components/dashboard/route-data";
import { ensureLiveTitleCounts } from "@/lib/career-catalog/live-counts";

export default async function DashboardCareerMapPage() {
  const billingGate = await getDashboardBillingGateState();
  const gateProfile = billingGate.accessAllowed ? billingGate.profile : null;
  const gateProfileId = gateProfile?.id ?? null;
  // Load server state, career map, live title counts, and proof statuses in one
  // parallel round (proof statuses also share the per-request cache with course).
  const [state, mapResult, , preloadedStatuses] = await Promise.all([
    getDashboardServerState({ summaryScope: "lean" }),
    loadLearnerCareerMap(gateProfileId),
    ensureLiveTitleCounts(),
    gateProfileId
      ? loadProofStatuses({ learnerProfileId: gateProfileId, published: Boolean(gateProfile?.published) })
      : Promise.resolve(null),
  ]);
  const user = state.user;
  const statuses = mapResult.status === "ok" && gateProfileId ? preloadedStatuses : null;

  return (
    <DashboardShell
      activeTab="map"
      headerTitle={(
        <span className="flex items-center gap-3">
          <i className="fa-solid fa-route text-emerald-400"></i> Career Map
        </span>
      )}
      headerSubtitle="Your matched job titles, the skills that carry over and the proof plan behind it."
      operatorToolsHref={state.operatorToolsUrl}
      billingPortalEnabled={Boolean(state.billing.subscription)}
      runtimeBootstrap={buildDashboardRuntimeBootstrap(state)}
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
      <div className="rm" style={{ minHeight: 0, background: "transparent" }}>
        {mapResult.status === "ok" ? (
          <RouteCareerMapView value={mapResult.value} statuses={statuses} />
        ) : mapResult.status === "error" ? (
          <RouteCareerMapUnavailable />
        ) : (
          <RouteCareerMapEmpty />
        )}
      </div>
    </DashboardShell>
  );
}
