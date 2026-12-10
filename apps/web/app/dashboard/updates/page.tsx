import { DashboardShell } from "@/components/dashboard-runtime-shell";
import { resolveLearnerRoleLabel, type DashboardSummary, type Project } from "@aitutor/shared";
import { buildDashboardRuntimeBootstrap, getDashboardServerState } from "@/app/dashboard/_lib";

type ActivityKind = "start" | "success" | "error";

type ActivityEntry = {
  id: string;
  title: string;
  detail: string | null;
  kind: ActivityKind;
  createdAt: string;
};

function relativeTimeLabel(input: string | null | undefined) {
  if (!input) return "Just now";
  const ts = Date.parse(String(input));
  if (!Number.isFinite(ts)) return "Just now";
  const deltaSeconds = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (deltaSeconds < 60) return "Just now";
  if (deltaSeconds < 3600) return `${Math.floor(deltaSeconds / 60)} min ago`;
  if (deltaSeconds < 86400) return `${Math.floor(deltaSeconds / 3600)} hr ago`;
  return `${Math.floor(deltaSeconds / 86400)} day ago`;
}

function timeValue(input: string | null | undefined) {
  const ts = Date.parse(String(input || ""));
  return Number.isFinite(ts) ? ts : 0;
}

function actionTone(kind: ActivityKind) {
  if (kind === "error") {
    return {
      card: "border-red-300 bg-red-50",
      icon: "bg-red-100 text-red-600",
      iconName: "fa-triangle-exclamation",
    };
  }
  if (kind === "start") {
    return {
      card: "border-amber-300 bg-amber-50",
      icon: "bg-amber-100 text-amber-600",
      iconName: "fa-play",
    };
  }
  return {
    card: "border-emerald-300 bg-emerald-50",
    icon: "bg-emerald-100 text-emerald-600",
    iconName: "fa-circle-check",
  };
}

function toUserAction(event: DashboardSummary["latestEvents"][number]) {
  const message = String(event?.message || "").trim();
  if (!message) return null;
  const lower = message.toLowerCase();
  const payload = event?.payload && typeof event.payload === "object" ? (event.payload as Record<string, unknown>) : {};
  const reason = String(payload.reason || "").toLowerCase();
  if (reason === "scheduler_refresh_slot") return null;
  if (lower.includes("memory.refresh")) return null;
  if (lower.includes("daily update")) return null;

  if (lower.includes("onboarding session") && lower.includes("started")) {
    return { title: "Signed up and started onboarding", detail: null, kind: "start" as const };
  }
  if (lower.includes("assessment") && lower.includes("submitted")) {
    return { title: "Completed your assessment", detail: null, kind: "success" as const };
  }
  if (lower.includes("profile") && lower.includes("published")) {
    return { title: "Published your public profile", detail: null, kind: "success" as const };
  }
  if (lower.includes("project created")) {
    return { title: "Started a project pack", detail: null, kind: "start" as const };
  }
  if (lower.includes("project completed")) {
    return { title: "Completed a project pack", detail: null, kind: "success" as const };
  }
  if (lower.includes("proof attached")) {
    return { title: "Attached proof to a project", detail: null, kind: "success" as const };
  }
  if (lower.includes("project.generate_website queued") || lower.includes("project.generate_artifact queued")) {
    return { title: "Started a project pack", detail: null, kind: "start" as const };
  }
  if (lower.includes("generation completed")) {
    return { title: "Generated a project artifact", detail: null, kind: "success" as const };
  }
  if (lower.includes("project.chat queued")) {
    return { title: "Asked Chat Tutor for help", detail: null, kind: "start" as const };
  }
  if (lower.includes("project.chat completed")) {
    return { title: "Received Chat Tutor guidance", detail: null, kind: "success" as const };
  }
  if (lower.includes("failed") || String(event?.type || "").toLowerCase().includes("failed")) {
    return { title: "A requested action failed", detail: message, kind: "error" as const };
  }
  return null;
}

function toProjectLogAction(project: Project, entry: Project["buildLog"][number]) {
  const message = String(entry?.message || "").trim();
  if (!message) return null;
  const lower = message.toLowerCase();
  if (lower.startsWith("project ") && lower.includes(" created.")) {
    return { title: `Started ${project.title}`, detail: null, kind: "start" as const };
  }
  if (lower.startsWith("module started:")) {
    return {
      title: `Started ${project.title}`,
      detail: message.replace(/^Module started:\s*/i, ""),
      kind: "start" as const,
    };
  }
  if (lower.startsWith("step completed:")) {
    return {
      title: `Completed a step in ${project.title}`,
      detail: message.replace(/^Step completed:\s*/i, ""),
      kind: "success" as const,
    };
  }
  if (lower.includes("module checklist completed")) {
    return {
      title: `Completed ${project.title}`,
      detail: "Checklist complete. Add proof or publish it when ready.",
      kind: "success" as const,
    };
  }
  if (
    lower.includes("proof link added") ||
    lower.includes("proof upload saved") ||
    lower.includes("artifact generated") ||
    lower.includes("website artifact generated")
  ) {
    return { title: `Attached proof to ${project.title}`, detail: null, kind: "success" as const };
  }
  if (lower.includes("reply generated")) {
    return { title: `Used Chat Tutor on ${project.title}`, detail: null, kind: "success" as const };
  }
  return null;
}

function deriveActivityEntries(summary: DashboardSummary | null): ActivityEntry[] {
  if (!summary) return [];
  const actions: ActivityEntry[] = [];

  for (const event of (summary.latestEvents ?? []).slice(0, 30)) {
    const action = toUserAction(event);
    if (!action) continue;
    actions.push({
      id: event.id,
      title: action.title,
      detail: action.detail,
      kind: action.kind,
      createdAt: event.createdAt,
    });
  }

  for (const project of summary.projects ?? []) {
    for (const entry of project.buildLog ?? []) {
      const action = toProjectLogAction(project, entry);
      if (!action) continue;
      actions.push({
        id: entry.id,
        title: action.title,
        detail: action.detail,
        kind: action.kind,
        createdAt: entry.createdAt,
      });
    }

    const projectCreatedAt = timeValue(project.createdAt);
    const projectUpdatedAt = timeValue(project.updatedAt);
    const finishedQuickly =
      (project.state === "built" || project.state === "showcased") &&
      projectCreatedAt > 0 &&
      projectUpdatedAt > 0 &&
      Math.abs(projectUpdatedAt - projectCreatedAt) < 300000;

    if (!finishedQuickly && projectCreatedAt > 0) {
      actions.push({
        id: `project-created-${project.id}`,
        title: `Started ${project.title}`,
        detail: null,
        kind: "start",
        createdAt: project.createdAt,
      });
    }
    if ((project.state === "built" || project.state === "showcased") && projectUpdatedAt > 0) {
      actions.push({
        id: `project-completed-${project.id}`,
        title: `Completed ${project.title}`,
        detail: null,
        kind: "success",
        createdAt: project.updatedAt,
      });
    }
  }

  const gamification = summary.gamification;
  for (const achievement of gamification?.achievements ?? []) {
    if (!achievement.unlocked || !achievement.unlockedAt) continue;
    actions.push({
      id: `achievement-${achievement.key}`,
      title: `Achievement unlocked: ${achievement.title}`,
      detail: achievement.description || null,
      kind: "success",
      createdAt: achievement.unlockedAt,
    });
  }
  for (const badge of gamification?.badges ?? []) {
    if (!badge.unlocked || !badge.unlockedAt) continue;
    actions.push({
      id: `badge-${badge.key}`,
      title: `Badge unlocked: ${badge.title}`,
      detail: badge.description || null,
      kind: "success",
      createdAt: badge.unlockedAt,
    });
  }

  actions.sort((left, right) => timeValue(right.createdAt) - timeValue(left.createdAt));

  const deduped: ActivityEntry[] = [];
  const seen = new Set<string>();
  for (const entry of actions) {
    const key = [entry.title, String(entry.detail || ""), relativeTimeLabel(entry.createdAt)].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(entry);
  }
  return deduped;
}

export default async function DashboardUpdatesPage() {
  // Full scope (it shows latest events), so it also carries the daily update:
  // the client reuses this bootstrap for Home, whose hero shows that update.
  const state = await getDashboardServerState({ includePendingJobs: false });
  const user = state.user;
  const entries = deriveActivityEntries(state.summary);
  return (
    <DashboardShell
      activeTab="activity"
      headerTitle={(
        <span className="flex items-center gap-3">
          <i className="fa-solid fa-clock-rotate-left text-white"></i> Activity Log
        </span>
      )}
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
      decor={<div className="absolute top-0 right-1/4 w-[400px] h-[300px] bg-slate-400/10 blur-[120px] pointer-events-none"></div>}
    >
      <div className="p-10 max-w-4xl mx-auto w-full pb-24 space-y-4">
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <h2 className="text-lg font-[Outfit] font-semibold text-slate-900">Recent user activity</h2>
              <p className="text-xs text-slate-500 mt-1">Sign-up and build actions only.</p>
            </div>
            <button type="button" data-updates-refresh="1" className="btn btn-secondary text-xs">
              <i className="fa-solid fa-rotate-right mr-2"></i>Refresh Activity
            </button>
          </div>
          {entries.length ? (
            entries.map((entry) => {
              const tone = actionTone(entry.kind);
              return (
                <article key={entry.id} className={`glass p-5 rounded-xl border ${tone.card} flex gap-4`}>
                  <div className={`w-10 h-10 rounded shrink-0 ${tone.icon} flex items-center justify-center mt-1`}>
                    <i className={`fa-solid ${tone.iconName}`}></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-3 mb-1">
                      <h4 className="font-medium text-slate-900 text-base">{entry.title}</h4>
                      <span className="text-[10px] text-slate-500 whitespace-nowrap">{relativeTimeLabel(entry.createdAt)}</span>
                    </div>
                    {entry.detail ? <p className="text-xs text-slate-600">{entry.detail}</p> : null}
                  </div>
                </article>
              );
            })
          ) : (
            <div className="glass p-5 rounded-xl border border-slate-300 bg-slate-50 text-slate-700">
              No user actions yet. Start a pack or message Chat Tutor to populate this feed.
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
