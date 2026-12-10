/**
 * Left panel of /sign-up when the visitor arrives from a career map
 * (`?from=map`, see CAREER_MAP_SIGNUP_HREF). Says the map is saved and what
 * Career Builder unlocks next. Without `from=map` the page keeps its default panel.
 */

export function isSignUpFromMap(from: string | string[] | undefined | null) {
  const value = Array.isArray(from) ? from[0] : from;
  return typeof value === "string" && value.trim().toLowerCase() === "map";
}

const PIECES = [
  {
    title: "Your portfolio site",
    copy: "Your own public portfolio site (yourname.myaiskilltutor.app) with a live, interactive proof tool.",
  },
  {
    title: "Verified skill badges",
    copy: "Verified skill badges anyone can check — add them straight to LinkedIn.",
  },
  {
    title: "Coach & scenarios",
    copy: "Guided skill modules, an AI coach that knows your Career Map, and 8 workplace AI scenarios.",
  },
] as const;

export function SignUpMapPanel() {
  return (
    <section className="min-w-0 max-w-xl space-y-4 sm:space-y-6" data-testid="sign-up-from-map">
      <span className="inline-flex items-center rounded-full border border-emerald-200 bg-white/80 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 shadow-sm sm:px-4 sm:py-2 sm:text-xs">
        Career map saved
      </span>
      <div className="space-y-3 sm:space-y-4">
        <h1 className="font-[Outfit] text-3xl font-semibold leading-[1.05] tracking-tight text-slate-950 sm:text-5xl">
          Your map is saved. Now build the proof.
        </h1>
        <p className="max-w-lg text-sm leading-6 text-slate-600 sm:text-lg sm:leading-7">
          Create your account and your Career Map comes with you. Start your 90-Day Career Switch to build live proof hiring managers can test.
        </p>
      </div>
      <ol className="grid gap-3 text-sm text-slate-700 sm:grid-cols-3">
        {PIECES.map((piece, index) => (
          <li key={piece.title} className="rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
              {index + 1}. {piece.title}
            </div>
            <div className="mt-2 font-medium text-slate-900">{piece.copy}</div>
          </li>
        ))}
      </ol>
      <p className="text-sm leading-6 text-slate-600" data-testid="sign-up-from-map-pricing">
        Free Career Map · $99 for 90 days when you&apos;re ready (no subscription, 7-day money-back guarantee). Prefer monthly? $49.99/mo with a 7-day trial.
      </p>
    </section>
  );
}
