import { getCareerMapTitle, resolveLearnerRoleLabel } from "@aitutor/shared";
import { DashboardShell } from "@/components/dashboard-runtime-shell";
import { buildDashboardRuntimeBootstrap, getDashboardServerState } from "@/app/dashboard/_lib";
import { loadLearnerCareerMap, loadProofStatuses } from "@/components/dashboard/route-data";
import { ProofStudioHub, type ProofStudioLabSummary } from "@/components/dashboard/route-proof-hub";
import { ProofToolConfigurator } from "@/components/proof/proof-tool-configurator";
import { getProofToolConfig } from "@/components/proof/proof-tool-store";
import { selectDefaultProofToolTemplate } from "@/components/proof/proof-tool-templates";
import { SandboxStudio } from "@/components/proof/sandbox-studio";
import { getPublishedSandboxApp } from "@/lib/proof/sandbox-store";
import { VerifiedBadgesStrip } from "@/components/badges/verified-badges-strip";
import { listVerifiedBadgesForLearner } from "@/lib/badges/resolve-badge";
import { modelLabEnabled } from "@/lib/model-lab/config";
import { listModelLabRunsForProfile } from "@/lib/model-lab/store";
import { runtimeListProjectsByUser } from "@/lib/runtime";
import { getSiteUrl } from "@/lib/site";

function absoluteUrl(path: string | null) {
  if (!path) return null;
  try {
    return new URL(path, `${getSiteUrl()}/`).toString();
  } catch {
    return path;
  }
}

/** Latest model lab run for the hub card; null hides the card (lab off, or runs could not be loaded). */
async function loadLabSummary(learnerProfileId: string | null): Promise<ProofStudioLabSummary | null> {
  if (!learnerProfileId || !modelLabEnabled()) return null;
  try {
    const runs = await listModelLabRunsForProfile(learnerProfileId);
    const latest = runs[0];
    if (!latest) return { state: "none", runCount: 0 };
    const state = latest.status === "ready" ? "ready" : latest.status === "failed" ? "failed" : "running";
    return { state, runCount: runs.length };
  } catch {
    return null;
  }
}

export default async function DashboardProofStudioPage() {
  const state = await getDashboardServerState();
  const user = state.user;
  const learnerProfileId = user?.id ?? null;
  const published = Boolean(user?.published);
  const [mapResult, statuses, lab, savedToolConfig, publishedSandboxApp, verifiedBadges] = await Promise.all([
    loadLearnerCareerMap(learnerProfileId),
    learnerProfileId
      ? loadProofStatuses({ learnerProfileId, published })
      : Promise.resolve({ site: null, model: null, log: null }),
    loadLabSummary(learnerProfileId),
    learnerProfileId ? getProofToolConfig(learnerProfileId).catch(() => null) : Promise.resolve(null),
    learnerProfileId ? getPublishedSandboxApp(learnerProfileId).catch(() => null) : Promise.resolve(null),
    user
      ? runtimeListProjectsByUser(user.id)
          .then((projects) => listVerifiedBadgesForLearner({ profile: user, projects }))
          .catch(() => [])
      : Promise.resolve([]),
  ]);
  const newTitle = mapResult.status === "ok" ? getCareerMapTitle(mapResult.value.map.primary.titleId)?.title ?? null : null;
  const resolvedRole = newTitle ?? resolveLearnerRoleLabel({ headline: user?.headline, careerPathId: user?.careerPathId });
  const initialToolConfig = savedToolConfig ?? {
    templateId: selectDefaultProofToolTemplate({
      careerPathId: user?.careerPathId,
      title: newTitle,
      headline: user?.headline,
    }),
  };

  return (
    <DashboardShell
      activeTab="proof"
      headerTitle={(
        <span className="flex items-center gap-3">
          <i className="fa-solid fa-award text-emerald-400"></i> Proof Studio
        </span>
      )}
      headerSubtitle="Your site, voice model and build log, in one place."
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
        <ProofStudioHub
          statuses={statuses}
          publicUrl={published ? absoluteUrl(state.publicProfileUrl) : null}
          mapState={mapResult.status}
          newTitle={newTitle}
          lab={lab}
        />
        <div style={{ maxWidth: 960, margin: "0 auto", padding: "0 clamp(16px, 4vw, 40px) 48px", display: "flex", flexDirection: "column", gap: 28 }}>
          <ProofToolConfigurator
            initialConfig={initialToolConfig}
            ownerName={user?.name ?? state.seed?.name ?? "Learner"}
            ownerRole={resolvedRole}
            publicHandle={user?.handle ?? null}
            showPreview={true}
          />
          <SandboxStudio
            initialApp={publishedSandboxApp}
            publicPath={state.publicProfileUrl ?? undefined}
            targetRole={resolvedRole}
          />
          <VerifiedBadgesStrip
            badges={verifiedBadges}
            heading="Your verified skill badges"
            subtitle="Share your public verification links or add verified skills directly to LinkedIn."
            surface="remap"
            contained={false}
            showLinkedInAction={true}
            showCopyAction={true}
            showEmptyState={true}
            siteUrl={getSiteUrl()}
          />
        </div>
      </div>
    </DashboardShell>
  );
}
