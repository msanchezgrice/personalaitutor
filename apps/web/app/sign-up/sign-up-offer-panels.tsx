/**
 * Left panels of /sign-up for visitors who came for the paid plan rather than
 * the free map (Dec 9 QA):
 * - `?from=model_lab` (ad landing pages, /train-your-own-model): repeats the
 *   Model Lab offer, the 7-day trial and that a card is required.
 * - `?from=pricing` (home page pricing button): the plan, without claiming a
 *   map was saved.
 * Same visual language as SignUpMapPanel so the page stays consistent.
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
const PRICE_LINE = "7-day free trial, then $49.99/month. Card required; cancel before day 7 and you pay nothing. Or choose Annual ($299/year) at checkout.";

const LAB_STEPS = [
  { title: "Add your samples", copy: "Paste in five or more pieces of your own writing: emails, briefs, specs." },
  { title: "Train it", copy: "Model Lab fine-tunes a LoRA adapter on an open model. Watch the loss curve as it learns." },
  { title: "Compare", copy: "Run the same prompt through your model and the untuned base, side by side." },
] as const;

export function SignUpModelLabPanel() {
  return (
    <section className="min-w-0 max-w-xl space-y-4 sm:space-y-6" data-testid="sign-up-from-model-lab">
      <span className={CHIP}>Model Lab · 7-day free trial</span>
      <div className="space-y-3 sm:space-y-4">
        <h1 className={H1}>Train a real AI model on your own work.</h1>
        <p className={LEDE}>
          Create your account, start the trial, and Model Lab opens next. Real fine-tuning, no code, and a side-by-side you can walk an
          interviewer through.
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
        {PRICE_LINE} Model Lab is included, up to a monthly number of training runs.
      </p>
    </section>
  );
}

const PLAN_PIECES = [
  { title: "Career map", copy: "The AI-era title your work fits, with every skill backed by a line you wrote." },
  { title: "Model Lab", copy: "Fine-tune an open model on your own writing and compare it with the base." },
  { title: "Proof Studio", copy: "A public site, a voice model and a build log that back up your new title." },
] as const;

export function SignUpPricingPanel() {
  return (
    <section className="min-w-0 max-w-xl space-y-4 sm:space-y-6" data-testid="sign-up-from-pricing">
      <span className={CHIP}>Career Builder · 7-day free trial</span>
      <div className="space-y-3 sm:space-y-4">
        <h1 className={H1}>Your experience isn&apos;t obsolete. Build the proof.</h1>
        <p className={LEDE}>Create your account and start the trial. Everything in Career Builder opens right after.</p>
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
        {PRICE_LINE}
      </p>
    </section>
  );
}
