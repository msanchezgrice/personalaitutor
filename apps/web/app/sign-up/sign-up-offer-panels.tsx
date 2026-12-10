/**
 * Left panels of /sign-up for visitors who came for the paid plan rather than
 * the free map:
 * - `?from=model_lab` (ad landing pages, /train-your-own-model): explains the
 *   hands-on AI portfolio studio & 90-Day Career Switch pass.
 * - `?from=pricing` (home page pricing button): highlights the 90-Day Career
 *   Switch ($99 one-time) with the monthly option nearby.
 */

export function signUpFromValue(from: string | string[] | undefined | null): string | null {
  const value = Array.isArray(from) ? from[0] : from;
  return typeof value === "string" ? value.trim().toLowerCase() : null;
}

const CHIP =
  "inline-flex items-center rounded-full border border-emerald-200 bg-white/80 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 shadow-sm sm:px-4 sm:py-2 sm:text-xs";
const H1 = "font-[Outfit] text-3xl font-semibold leading-[1.05] tracking-tight text-slate-950 sm:text-5xl";
const LEDE = "max-w-lg text-sm leading-6 text-slate-600 sm:text-lg sm:leading-7";
const CARD = "rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm";
const PRICE_LINE =
  "90-Day Career Switch: $99 one-time · no subscription · 7-day money-back guarantee. Prefer monthly? $49.99/mo with a 7-day trial.";

const LAB_STEPS = [
  { title: "Add your examples", copy: "Bring five or more real pieces from your work: launch notes, emails, briefs, or specs." },
  { title: "Train & compare", copy: "Customize an AI workflow on your examples, run held-out checks, and compare against the base model." },
  { title: "Show live proof", copy: "Publish your portfolio site and share verified skill badges hiring managers can inspect without signing in." },
] as const;

export function SignUpModelLabPanel() {
  return (
    <section className="min-w-0 max-w-xl space-y-4 sm:space-y-6" data-testid="sign-up-from-model-lab">
      <span className={CHIP}>90-Day Career Switch · $99 one-time</span>
      <div className="space-y-3 sm:space-y-4">
        <h1 className={H1}>Build real AI proof from your own work.</h1>
        <p className={LEDE}>
          Create your account to build custom AI workflows, ship portfolio projects, and publish live proof hiring managers
          can test.
        </p>
      </div>
      <ol className="grid gap-3 text-sm text-slate-700 sm:grid-cols-3">
        {LAB_STEPS.map((step, index) => (
          <li key={step.title} className={CARD}>
            <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
              {index + 1}. {step.title}
            </div>
            <div className="mt-2 font-medium text-slate-900">{step.copy}</div>
          </li>
        ))}
      </ol>
      <p className="text-sm leading-6 text-slate-600" data-testid="sign-up-from-model-lab-pricing">
        {PRICE_LINE}
      </p>
    </section>
  );
}

const PLAN_PIECES = [
  { title: "Career map", copy: "The AI-era title your work fits, with every skill backed by a line you wrote." },
  {
    title: "Portfolio site",
    copy: "Your own public portfolio site (yourname.myaiskilltutor.app) with a live, interactive proof tool.",
  },
  {
    title: "Coaching & badges",
    copy: "Guided skill modules, an AI coach, weekly build logs, and verified skill badges for LinkedIn.",
  },
] as const;

export function SignUpPricingPanel({ plan = null }: { plan?: string | null } = {}) {
  const isMonthly = plan === "month";
  const isAnnual = plan === "year";
  const chip = isMonthly
    ? "Monthly · $49.99/mo · 7-day free trial"
    : isAnnual
      ? "Annual · $299/yr · 7-day free trial"
      : "90-Day Career Switch · $99 one-time";
  const lede = isMonthly
    ? "Free Career Map · Free for 7 days, then $49.99/mo (card required at checkout, cancel anytime). Prefer one-time? $99 for 90 days."
    : isAnnual
      ? "Free Career Map · Free for 7 days, then $299/yr (card required at checkout, cancel anytime). Prefer one-time? $99 for 90 days."
      : "Free Career Map · $99 for 90 days when you're ready. No subscription, and your earned badges stay verifiable forever.";
  const priceLine = isMonthly
    ? "Monthly: $49.99/mo with a 7-day trial · cancel anytime. Or switch to the 90-Day Career Switch ($99 one-time · no subscription) at checkout."
    : isAnnual
      ? "Annual: $299/yr with a 7-day trial · cancel anytime. Or switch to the 90-Day Career Switch ($99 one-time · no subscription) at checkout."
      : PRICE_LINE;

  return (
    <section className="min-w-0 max-w-xl space-y-4 sm:space-y-6" data-testid="sign-up-from-pricing">
      <span className={CHIP}>{chip}</span>
      <div className="space-y-3 sm:space-y-4">
        <h1 className={H1}>Your experience isn&apos;t obsolete. Build the proof.</h1>
        <p className={LEDE}>{lede}</p>
      </div>
      <ol className="grid gap-3 text-sm text-slate-700 sm:grid-cols-3">
        {PLAN_PIECES.map((piece) => (
          <li key={piece.title} className={CARD}>
            <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">{piece.title}</div>
            <div className="mt-2 font-medium text-slate-900">{piece.copy}</div>
          </li>
        ))}
      </ol>
      <p className="text-sm leading-6 text-slate-600" data-testid="sign-up-from-pricing-line">
        {priceLine}
      </p>
    </section>
  );
}
