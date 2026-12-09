import { coachStripLabel, type TutorCoachContext } from "@/lib/tutor/coach-context";
import type { CoachingModeChip } from "@/lib/tutor/coaching-modes";

/**
 * "Coach Context" strip for /dashboard/chat (Wave 2). Server-rendered and
 * outside the transcript the dashboard runtime rewrites, so it stays visible
 * for the whole conversation. Mode chips use `data-chat-starter-prompt`, which
 * gemini-runtime.js already sends through its delegated starter listener
 * (streaming, history persistence and retry included), so switching modes
 * works at any point in the chat.
 *
 * Layout: one compact row on desktop; on a 360px screen the chips scroll
 * horizontally instead of stacking, so the composer stays above the fold.
 */
export function CoachContextStrip({ coach, chips }: { coach: TutorCoachContext; chips: CoachingModeChip[] }) {
  const label = coachStripLabel(coach);
  return (
    <section
      aria-label="Coach context"
      className="px-3 sm:px-4 md:px-8 pt-3 z-10 flex-shrink-0"
      data-chat-coach-context="1"
      data-chat-coach-grounded={coach.grounded ? "1" : "0"}
      data-testid="chat-coach-context"
    >
      <div className="max-w-4xl mx-auto rounded-2xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2.5 sm:px-4">
        <div className="flex items-start gap-2 min-w-0">
          <i
            className={`fa-solid ${coach.grounded ? "fa-compass" : "fa-circle-info"} text-emerald-500 text-xs mt-1 flex-shrink-0`}
            aria-hidden="true"
          ></i>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-gray-100 leading-snug break-words" data-testid="chat-coach-headline">
              {label.headline}
            </p>
            {label.detail ? (
              <p className="text-[11px] text-gray-400 leading-snug mt-0.5 break-words" data-testid="chat-coach-detail">
                {label.detail}
              </p>
            ) : null}
          </div>
          {coach.grounded ? (
            <a
              href="/dashboard/map"
              className="hidden sm:inline text-[11px] text-emerald-600 hover:text-emerald-500 whitespace-nowrap flex-shrink-0 mt-0.5"
            >
              View map
            </a>
          ) : (
            <a
              href="/dashboard/map"
              className="text-[11px] font-semibold text-emerald-600 hover:text-emerald-500 whitespace-nowrap flex-shrink-0 mt-0.5"
              data-testid="chat-coach-build-map"
            >
              Build my Career Map
            </a>
          )}
        </div>
        <div
          className="mt-2 -mx-1 px-1 flex gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible pb-0.5"
          role="group"
          aria-label="Coaching modes"
          data-chat-coach-modes="1"
        >
          {chips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-black/20 px-3 py-1.5 text-xs text-gray-200 hover:border-emerald-500/60 hover:bg-emerald-500/10 transition whitespace-nowrap flex-shrink-0 min-h-[32px]"
              data-chat-starter-prompt={chip.prompt}
              data-chat-starter-id={`coach-${chip.id}`}
              data-chat-coach-mode={chip.id}
              data-testid={`chat-coach-mode-${chip.id}`}
              title={chip.description}
              aria-label={`${chip.label}: ${chip.description}`}
            >
              <i className={`fa-solid ${chip.icon} text-emerald-500 text-[10px]`} aria-hidden="true"></i>
              {chip.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
