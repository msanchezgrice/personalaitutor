import type { Metadata } from "next";
import Link from "next/link";
import { resolveLearnerRoleLabel } from "@aitutor/shared";
import { DashboardShell } from "@/components/dashboard-runtime-shell";
import { ModelLab } from "@/components/proof/model-lab";
import { buildDashboardRuntimeBootstrap, getDashboardBillingGateState, getDashboardServerState } from "@/app/dashboard/_lib";
import { runsLeftThisMonth } from "@/lib/model-lab/caps";
import { getModelLabConfig } from "@/lib/model-lab/config";
import { canTrainOn } from "@/lib/model-lab/pairs";
import { scanSamplesForSensitive, type SensitiveSampleFinding } from "@/lib/model-lab/sensitive";
import { failStaleModelLabRuns, listModelLabRunsForProfile } from "@/lib/model-lab/store";
import { toModelLabRunView, type ModelLabRunView } from "@/lib/model-lab/types";
import { listVoiceModelSamples, listVoiceModelsForProfile } from "@/lib/voice-model/store";

export const metadata: Metadata = {
  title: "Model lab | Proof Studio",
  robots: { index: false, follow: false },
};

/** Proof Studio: fine-tune a small open model (LoRA, on River) on the learner's own writing. */
export default async function DashboardProofLabPage() {
  const billingGate = await getDashboardBillingGateState();
  const gateProfileId = billingGate.accessAllowed ? billingGate.profile?.id ?? null : null;
  const config = getModelLabConfig();

  const modelsWithSensitivityPromise = gateProfileId
    ? (async () => {
        const models = await listVoiceModelsForProfile(gateProfileId);
        const sensitiveByModel = new Map<string, SensitiveSampleFinding[]>();
        if (config.enabled) {
          await Promise.all(
            models
              .filter((model) => canTrainOn(model.sampleCount))
              .map(async (model) => {
                try {
                  const rows = await listVoiceModelSamples(model.id);
                  sensitiveByModel.set(
                    model.id,
                    scanSamplesForSensitive(rows.map((row) => ({ content: row.content, title: row.title }))),
                  );
                } catch {
                  // The server check still runs when training starts.
                }
              }),
          );
        }
        return { models, sensitiveByModel };
      })()
    : Promise.resolve({ models: [], sensitiveByModel: new Map<string, SensitiveSampleFinding[]>() });

  const runsStatePromise = gateProfileId
    ? (async () => {
        try {
          const [rawRuns, runsLeft] = await Promise.all([
            listModelLabRunsForProfile(gateProfileId),
            runsLeftThisMonth({ learnerProfileId: gateProfileId, config }),
          ]);
          const runs = (await failStaleModelLabRuns(rawRuns)).map(toModelLabRunView);
          return { runs, runsLeft, loadError: false };
        } catch {
          return { runs: [] as ModelLabRunView[], runsLeft: config.runsPerMonth, loadError: true };
        }
      })()
    : Promise.resolve({ runs: [] as ModelLabRunView[], runsLeft: config.runsPerMonth, loadError: false });

  const [state, { models, sensitiveByModel }, { runs, runsLeft, loadError }] = await Promise.all([
    getDashboardServerState({ summaryScope: "lean" }),
    modelsWithSensitivityPromise,
    runsStatePromise,
  ]);
  const user = state.user;
  const learnerProfileId = user?.id ?? null;

  return (
    <DashboardShell
      activeTab="proof"
      headerTitle="Model lab"
      headerSubtitle="Proof Studio · fine-tune a model on your own writing"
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
        <p style={{ margin: 0, padding: "16px clamp(16px, 3vw, 32px) 0", maxWidth: 1040, marginInline: "auto" }}>
          <Link href="/dashboard/proof" prefetch={false}>← Proof Studio</Link>
        </p>
        {learnerProfileId ? (
          <>
            {loadError ? (
              <p className="rm-alert rm-alert--error" style={{ margin: 32 }}>
                Your earlier lab runs could not be loaded. Reload the page to try again.
              </p>
            ) : null}
            <ModelLab
              enabled={config.enabled && !loadError}
              voiceModels={models.map((model) => ({
                id: model.id,
                name: model.name,
                sampleCount: model.sampleCount,
                sampleType: model.sampleType,
                sensitive: sensitiveByModel.get(model.id) ?? [],
              }))}
              initialRuns={runs}
              initialRunsLeft={runsLeft}
              plan={{
                baseModel: config.baseModel,
                loraRank: config.loraRank,
                learningRate: config.learningRate,
                maxSteps: config.maxSteps,
                runsPerMonth: config.runsPerMonth,
              }}
              publicPage={user?.handle ? { href: `/u/${user.handle}`, published: Boolean(user.published) } : null}
            />
          </>
        ) : (
          <p className="rm-alert" style={{ margin: 32 }}>
            Sign in to use the model lab.
          </p>
        )}
      </div>
    </DashboardShell>
  );
}
