import React from "react";
import { getCareerMapTitle, resolveLearnerRoleLabel, type Project } from "@aitutor/shared";
import { DashboardShell } from "@/components/dashboard-runtime-shell";
import { buildDashboardRuntimeBootstrap, getDashboardBillingGateState, getDashboardServerState } from "@/app/dashboard/_lib";
import { loadLearnerCareerMap, loadProofStatuses } from "@/components/dashboard/route-data";
import { ProofStudioHub, type ProofStudioLabSummary } from "@/components/dashboard/route-proof-hub";
import { InteractiveProofTool } from "@/components/proof/interactive-proof-tool";
import { ProofTabs } from "@/components/proof/proof-tabs";
import { ProofToolConfigurator } from "@/components/proof/proof-tool-configurator";
import { getProofToolConfig } from "@/components/proof/proof-tool-store";
import { selectDefaultProofToolTemplate } from "@/components/proof/proof-tool-templates";
import { SandboxStudio } from "@/components/proof/sandbox-studio";
import { WebsiteBuilder } from "@/components/proof/website-builder";
import { getPublishedSandboxApp } from "@/lib/proof/sandbox-store";
import { getPublicProfileProof } from "@/lib/public-profile-proof";
import { loadModuleTitles } from "@/lib/proof/project-modules";
import { getProofSite } from "@/lib/proof/site-store";
import { isProofSiteLive } from "@/lib/proof/site-publication";
import { defaultProofWebsiteConfig } from "@/lib/proof/website-config";
import { buildProofPageData } from "@/lib/proof/website-page-data";
import { getProofWebsiteConfig } from "@/lib/proof/website-store";
import { VerifiedBadgesStrip } from "@/components/badges/verified-badges-strip";
import { listVerifiedBadgesForLearner } from "@/lib/badges/resolve-badge";
import { isLearnerSiteHandle, learnerSiteUrl } from "@/lib/learner-sites";
import { modelLabEnabled } from "@/lib/model-lab/config";
import { listModelLabRunsForProfile } from "@/lib/model-lab/store";
import { runtimeListProjectsByUser } from "@/lib/runtime";
import { getSiteUrl } from "@/lib/site";
import { siteImagesSwitchedOn } from "@/lib/proof/site-image";
import { siteImageOwnerUrlPrefixFor } from "@/lib/proof/site-image-storage";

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
  const billingGate = await getDashboardBillingGateState();
  const gateProfile = billingGate.accessAllowed ? billingGate.profile : null;
  const gateProfileId = gateProfile?.id ?? null;
  const gatePublished = Boolean(gateProfile?.published);

  const [state, mapResult, statuses, lab, savedToolConfig, publishedSandboxApp, proofSite, savedWebsite] = await Promise.all([
    getDashboardServerState({ summaryScope: "lean" }),
    loadLearnerCareerMap(gateProfileId),
    gateProfileId
      ? loadProofStatuses({ learnerProfileId: gateProfileId, published: gatePublished })
      : Promise.resolve({ site: null, model: null, log: null }),
    loadLabSummary(gateProfileId),
    gateProfileId ? getProofToolConfig(gateProfileId).catch(() => null) : Promise.resolve(null),
    gateProfileId ? getPublishedSandboxApp(gateProfileId).catch(() => null) : Promise.resolve(null),
    gateProfileId ? getProofSite(gateProfileId).catch(() => null) : Promise.resolve(null),
    gateProfileId ? getProofWebsiteConfig(gateProfileId).catch(() => null) : Promise.resolve(null),
  ]);
  const user = state.user;
  const published = Boolean(user?.published);
  const projects: Project[] =
    state.summary?.projects ?? (user ? await runtimeListProjectsByUser(user.id).catch(() => []) : []);
  const proofResult = user ? getPublicProfileProof(user, projects).catch(() => null) : Promise.resolve(null);
  const [verifiedBadges, siteLive, proof, moduleTitles] = await Promise.all([
    user
      ? proofResult.then((publicProof) => listVerifiedBadgesForLearner({
          proof: publicProof ?? undefined,
          profile: user,
          projects,
          targetRole: savedWebsite?.targetTitle || proofSite?.newTitle || null,
        })).catch(() => [])
      : Promise.resolve([]),
    user && proofSite
      ? isProofSiteLive({ site: proofSite, profilePublished: published }).catch(() => false)
      : Promise.resolve(false),
    proofResult,
    user ? loadModuleTitles(user, projects) : Promise.resolve(new Map<string, string>()),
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
  const ownerName = user?.name ?? state.seed?.name ?? "Learner";
  const pageLive = published && (proofSite ? siteLive : true);
  const handle = user?.handle ?? null;
  const publicPath = handle ? `/u/${handle}` : null;
  const publicDomainUrl = handle && isLearnerSiteHandle(handle) ? learnerSiteUrl(handle) : null;
  const websiteConfig = savedWebsite ?? defaultProofWebsiteConfig();
  const pageData = user
    ? buildProofPageData({ profile: user, site: proofSite, projects, website: null, proof, moduleTitles, map: !proofSite && mapResult.status === "ok" ? mapResult.value.map : null })
    : null;

  const toolSection = savedToolConfig ? (
    <InteractiveProofTool
      templateId={savedToolConfig.templateId}
      title={savedToolConfig.title}
      scenarioNote={savedToolConfig.scenarioNote}
      customSampleCsv={savedToolConfig.customSampleCsv}
      ownerName={ownerName}
      ownerRole={websiteConfig.targetTitle || pageData?.newTitle || ""}
      contained={true}
    />
  ) : null;
  const publicBadgesSection = verifiedBadges.length ? (
    <VerifiedBadgesStrip badges={verifiedBadges} surface="remap" contained={true} showLinkedInAction={false} siteUrl={getSiteUrl()} />
  ) : null;

  const websiteTab = pageData ? (
    <WebsiteBuilder
      initialConfig={websiteConfig}
      saved={Boolean(savedWebsite)}
      pageData={pageData}
      publicPath={publicPath}
      publicDomainUrl={publicDomainUrl}
      pageLive={pageLive}
      sandboxApp={publishedSandboxApp}
      toolSection={toolSection}
      badgesSection={publicBadgesSection}
      imageUrlPrefix={user ? siteImageOwnerUrlPrefixFor(user.id) : null}
      imagesEnabled={siteImagesSwitchedOn() && Boolean(process.env.OPENAI_API_KEY?.trim())}
    />
  ) : (
    <p className="rm-alert rm-alert--error" role="alert">
      Sign in to design your proof website.
    </p>
  );

  return (
    <DashboardShell
      activeTab="proof"
      headerTitle={(
        <span className="flex items-center gap-3">
          <i className="fa-solid fa-award text-emerald-400"></i> Proof Studio
        </span>
      )}
      headerSubtitle="Your website, live mini-apps, proof tools and badges, in one place."
      operatorToolsHref={state.operatorToolsUrl}
      billingPortalEnabled={Boolean(state.billing.subscription)}
      runtimeBootstrap={buildDashboardRuntimeBootstrap(state)}
      initialUser={{
        name: ownerName,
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
        <div
          data-testid="proof-studio-workspace"
          style={{ maxWidth: 1320, margin: "0 auto", padding: "0 clamp(12px, 3vw, 40px) 48px", display: "flex", flexDirection: "column", gap: 20, minWidth: 0 }}
        >
          <ProofTabs
            ariaLabel="Proof Studio builders"
            syncHash={true}
            testId="proof-studio-tabs"
            tabs={[
              { id: "website", label: "Website Builder", caption: "Six styles with live preview", content: websiteTab },
              {
                id: "sandbox",
                label: "Mini-App Sandbox",
                caption: "Build · refine · publish",
                content: (
                  <SandboxStudio
                    initialApp={publishedSandboxApp}
                    publicPath={state.publicProfileUrl ?? undefined}
                    targetRole={resolvedRole}
                    initialAiAvailable={Boolean(process.env.OPENAI_API_KEY?.trim())}
                  />
                ),
              },
              {
                id: "workbench",
                label: "Proof Workbench",
                caption: "4 live tools",
                content: (
                  <ProofToolConfigurator
                    initialConfig={initialToolConfig}
                    ownerName={ownerName}
                    ownerRole={resolvedRole}
                    publicHandle={handle}
                    showPreview={true}
                  />
                ),
              },
              {
                id: "badges",
                label: "Verified Badges",
                caption: verifiedBadges.length ? `${verifiedBadges.length} earned` : "Share & verify",
                content: (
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
                ),
              },
            ]}
          />
        </div>
      </div>
    </DashboardShell>
  );
}
