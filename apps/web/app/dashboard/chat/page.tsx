import { DashboardShell } from "@/components/dashboard-runtime-shell";
import { resolveLearnerRoleLabel } from "@aitutor/shared";
import { buildDashboardRuntimeBootstrap, getDashboardBillingGateState, getDashboardServerState } from "@/app/dashboard/_lib";
import { resolveTutorFocusModule } from "@/lib/tutor-chat/learner-context";
import { loadTutorStarterContext } from "@/lib/tutor-chat/load-context";
import { buildTutorStarterPrompts } from "@/lib/tutor-chat/starter-prompts";
import { emptyCoachContext } from "@/lib/tutor/coach-context";
import { buildCoachingModeChips } from "@/lib/tutor/coaching-modes";
import { CoachContextStrip } from "@/components/chat/coach-context-strip";

/** `?module=<id>` from a lesson page keeps the tutor on that lesson. */
function moduleIdFromSearch(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const id = String(raw ?? "").trim().toLowerCase();
  return /^[a-z0-9-]{2,80}$/.test(id) ? id : null;
}

export default async function DashboardChatPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const billingGate = await getDashboardBillingGateState();
  const gateProfileId = billingGate.accessAllowed ? billingGate.profile?.id ?? null : null;
  const [state, params, starterBase] = await Promise.all([
    getDashboardServerState({ summaryScope: "lean" }),
    searchParams ?? Promise.resolve({}),
    gateProfileId ? loadTutorStarterContext(gateProfileId) : Promise.resolve(null),
  ]);
  const user = state.user;
  const activeProject = state.activeProject;
  const moduleId = moduleIdFromSearch((params as Record<string, string | string[] | undefined>).module);
  const moduleStatus = state.course?.levels.flatMap((level) => level.modules).find((entry) => entry.id === moduleId)?.status ?? null;
  const focusModule = resolveTutorFocusModule(moduleId, moduleStatus);
  // Career Map coaching context (Wave 2): drives the Coach Context strip and the 4 coaching-mode chips.
  const coachExtra = { activeTrack: state.course?.careerPathName ?? null, activeProjectTitle: activeProject?.title ?? null };
  const { targetTitle, coach } = starterBase
    ? {
        targetTitle: starterBase.targetTitle,
        coach: {
          ...starterBase.coach,
          activeTrack: coachExtra.activeTrack,
          activeProjectTitle: coachExtra.activeProjectTitle,
        },
      }
    : user
      ? await loadTutorStarterContext(user.id, coachExtra)
      : { targetTitle: null, coach: emptyCoachContext(coachExtra) };
  const coachChips = buildCoachingModeChips(coach);
  const starters = buildTutorStarterPrompts({
    module: focusModule,
    targetTitle,
    projectTitle: activeProject?.title ?? null,
    nextModuleTitle: state.course?.nextModule?.title ?? null,
  });
  const lessonHref = focusModule
    ? focusModule.kind === "tutor"
      ? `/dashboard/course/${focusModule.id}`
      : state.course?.levels.flatMap((level) => level.modules).find((entry) => entry.id === focusModule.id)?.href ?? "/dashboard/course"
    : null;
  const introText = focusModule
    ? `Hi, I’m your AI Skill Tutor. Let’s work on ${focusModule.title}. Ask about the idea, a step, or the proof you need, or pick a question below.`
    : activeProject?.title
      ? `Hi, I’m your AI Skill Tutor. We’ll use ${activeProject.title} to turn what you already know into AI work you can show. Tell me where you’re stuck and I’ll give you the next step.`
      : "Hi, I’m your AI Skill Tutor. I help you turn the experience you already have into AI skills and proof you can show. Tell me what you want to work on first.";
  return (
    <DashboardShell
      activeTab="chat"
      headerTitle="Chat Tutor"
      headerSubtitle={activeProject?.title ? `${activeProject.title} • Active Build` : "Active build"}
      hideHeaderActionsOnMobile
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
      decor={
        <>
          <div className="absolute inset-0 bg-glow opacity-30 top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2"></div>
          <div className="absolute top-0 right-1/4 w-[300px] h-[300px] bg-emerald-500/10 blur-[100px] pointer-events-none z-0"></div>
        </>
      }
    >
      <CoachContextStrip coach={coach} chips={coachChips} />

      <div className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6 z-10 custom-scrollbar pr-4">
        <div className="flex justify-center">
          <span className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold px-4 py-1 rounded-full bg-black/20 border border-white/5">
            Today
          </span>
        </div>
        <div className="flex items-start gap-4 max-w-4xl">
          <div className="w-8 h-8 rounded-full bg-gradient-to-b from-emerald-500 to-teal-600 flex items-center justify-center flex-shrink-0 mt-1 shadow-[0_0_10px_rgba(34, 69, 232,0.3)]">
            <i className="fa-solid fa-robot text-white text-[10px]"></i>
          </div>
          <div className="glass p-5 rounded-2xl rounded-tl-sm text-sm border-emerald-500/20 bg-emerald-500/5">
            <p>{introText}</p>
          </div>
        </div>
      </div>

      {/*
        Starter prompts and the lesson link sit outside the transcript, which the
        dashboard runtime rewrites. Pressing a chip sends its prompt
        (gemini-runtime.js hydrateChatPage, data-chat-starter-prompt).
      */}
      <div
        className="px-4 md:px-8 pb-2 z-10 flex-shrink-0"
        data-chat-starters="1"
        data-chat-module-id={focusModule?.id ?? undefined}
        data-chat-project-id={activeProject?.id ?? undefined}
        data-chat-module-title={focusModule?.title ?? undefined}
      >
        <div className="max-w-4xl mx-auto">
          {focusModule ? (
            <p className="text-xs text-gray-400 mb-2" data-chat-module-banner="1">
              Asking about <span className="font-semibold text-gray-200">{focusModule.title}</span>
              {lessonHref ? (
                <>
                  {" · "}
                  <a href={lessonHref} className="text-emerald-600 hover:text-emerald-500">
                    Back to the lesson
                  </a>
                </>
              ) : null}
            </p>
          ) : null}
          <p className="text-xs uppercase tracking-wide text-gray-500 mb-2">Try asking</p>
          <div className="flex flex-wrap gap-2">
            {starters.map((starter) => (
              <button
                key={starter.id}
                type="button"
                className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs text-gray-300 hover:border-emerald-500/40 transition"
                data-chat-starter-prompt={starter.prompt}
                data-chat-starter-id={starter.id}
                data-testid={`chat-starter-${starter.id}`}
                title={starter.prompt}
              >
                {starter.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="p-4 md:p-6 bg-transparent z-20 flex-shrink-0 border-t border-white/5">
        <div className="max-w-4xl mx-auto relative glass-panel p-2 rounded-2xl border-white/10 flex items-end shadow-2xl bg-black/40">
          <textarea
            aria-label="Message your tutor"
            className="flex-1 bg-transparent border-0 text-white text-sm resize-none focus:ring-0 px-4 py-3 min-h-[50px] max-h-32 custom-scrollbar placeholder-gray-500"
            placeholder="Tell me what you're trying to do..."
            rows={1}
          ></textarea>
          <button
            type="button"
            aria-label="Send message"
            className="w-10 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center text-white transition mb-0.5 shadow-lg shadow-emerald-500/50 disabled:opacity-60"
          >
            <i className="fa-solid fa-paper-plane text-xs ml-[-2px]"></i>
          </button>
        </div>
        <p className="text-center text-[10px] text-gray-500 mt-3 font-medium">
          Your tutor can make mistakes. Check anything important before you use it.
        </p>
      </div>
    </DashboardShell>
  );
}
