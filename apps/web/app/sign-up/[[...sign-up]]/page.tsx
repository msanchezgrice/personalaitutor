import type { Metadata } from "next";
import { SignUp } from "@clerk/nextjs";
import { experimental__simple as clerkSimple } from "@clerk/themes";
import { BRAND_NAME, getSiteUrl } from "@/lib/site";
import { AuthPageTracking } from "@/components/auth-page-tracking";
import { AuthWidgetFallback } from "@/components/auth-widget-fallback";
import { SignUpMapPanel, isSignUpFromMap } from "@/app/sign-up/sign-up-map-panel";
import { SignUpModelLabPanel, SignUpPricingPanel, signUpFromValue } from "@/app/sign-up/sign-up-offer-panels";

export const metadata: Metadata = {
  title: `${BRAND_NAME} | Sign Up`,
  robots: {
    index: false,
    follow: false,
  },
};

// New accounts with nowhere else to go start with the career map, the same first step the homepage offers.
const fallbackRedirect = "/map";

function safeRedirect(input?: string) {
  if (!input || typeof input !== "string") return fallbackRedirect;
  // "//host" and "/\\host" are read by browsers as another site, so only a single leading slash is a local path.
  if (input.startsWith("/")) return /^\/[/\\]/.test(input) ? fallbackRedirect : input;
  try {
    const url = new URL(input);
    const site = new URL(getSiteUrl());
    if (url.origin !== site.origin) return fallbackRedirect;
    return `${url.pathname}${url.search}` || fallbackRedirect;
  } catch {
    return fallbackRedirect;
  }
}

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect_url?: string; from?: string | string[]; plan?: string | string[] }>;
}) {
  const params = await searchParams;
  const forceRedirectUrl = safeRedirect(params?.redirect_url);
  // Visitors coming from a career map (?from=map) see what happens to their
  // map and what Proof Studio builds next; everyone else sees the default panel.
  const fromMap = isSignUpFromMap(params?.from);
  // Visitors coming from their assessment report (?from=assessment) already
  // have a score; everyone else gets the general panel.
  const fromParam = Array.isArray(params?.from) ? params?.from[0] : params?.from;
  const fromAssessment = fromParam === "assessment";
  const fromValue = signUpFromValue(params?.from);
  const planValue = signUpFromValue(params?.plan);
  const offerPanel =
    fromValue === "model_lab" ? (
      <SignUpModelLabPanel />
    ) : fromValue === "pricing" ? (
      <SignUpPricingPanel plan={planValue} />
    ) : null;

  return (
    <main className="min-h-screen bg-[#eef3f2] text-[#0f172a] px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-6xl">
        <a href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-emerald-700" data-testid="sign-up-home-link">
          <img src="/assets/branding/logo-mark.svg" alt="" width={28} height={28} className="h-7 w-7" />
          My AI Skill Tutor
        </a>
      </div>
      <div className="mx-auto grid min-h-[calc(100vh-3rem)] w-full max-w-6xl items-center gap-6 sm:gap-10 lg:min-h-[calc(100vh-5rem)] lg:grid-cols-[minmax(0,1fr),auto]">
        {offerPanel ? offerPanel : fromMap ? <SignUpMapPanel /> : fromAssessment ? (
        <section className="max-w-xl space-y-4 sm:space-y-6">
          <span className="inline-flex items-center rounded-full border border-emerald-200 bg-white/80 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 shadow-sm sm:px-4 sm:py-2 sm:text-xs">
            AI-readiness score
          </span>
          <div className="space-y-3 sm:space-y-4">
            <h1 className="font-[Outfit] text-3xl font-semibold leading-[1.05] tracking-tight text-slate-950 sm:text-5xl">
              <span className="sm:hidden">Your score is saved. Now raise it.</span>
              <span className="hidden sm:inline">Your score is saved. Create your account to start raising it.</span>
            </h1>
            <p className="max-w-lg text-sm leading-6 text-slate-600 sm:text-lg sm:leading-7">
              Tutor sessions that close one skill gap per week, real proof artifacts you can show, and your score
              trend over time — all attached to one profile.
            </p>
          </div>
          <div className="space-y-2 text-sm text-slate-700 sm:hidden">
            <div className="rounded-xl border border-slate-200 bg-white/80 px-4 py-3 shadow-sm">
              <span className="font-semibold text-slate-900">Tutor sessions:</span> Work each module step-by-step and close your top gaps.
            </div>
            <div className="rounded-xl border border-slate-200 bg-white/80 px-4 py-3 shadow-sm">
              <span className="font-semibold text-slate-900">Proof artifacts:</span> Turn every session into work you can actually show.
            </div>
            <div className="rounded-xl border border-slate-200 bg-white/80 px-4 py-3 shadow-sm">
              <span className="font-semibold text-slate-900">Score trend:</span> Watch your AI-readiness score move as you ship.
            </div>
          </div>
          <div className="hidden gap-3 text-sm text-slate-700 sm:grid sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm">
              <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Tutor sessions</div>
              <div className="mt-2 font-medium text-slate-900">Work each module step-by-step and close your top gaps.</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm">
              <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Proof artifacts</div>
              <div className="mt-2 font-medium text-slate-900">Turn every session into work you can actually show.</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm">
              <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Score trend</div>
              <div className="mt-2 font-medium text-slate-900">Watch your AI-readiness score move as you ship.</div>
            </div>
          </div>
        </section>
        ) : (
        <section className="max-w-xl space-y-4 sm:space-y-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-white/80 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 shadow-sm sm:px-4 sm:py-2 sm:text-xs">
              Free to start
            </span>
            <span className="text-xs font-medium text-slate-600 sm:text-sm" data-testid="sign-up-price-line">
              Free Career Map · $99 for 90 days when you&apos;re ready
            </span>
          </div>
          <div className="space-y-3 sm:space-y-4">
            <h1 className="font-[Outfit] text-3xl font-semibold leading-[1.05] tracking-tight text-slate-950 sm:text-5xl">
              Your experience isn&apos;t obsolete. Let&apos;s map it.
            </h1>
            <p className="max-w-lg text-sm leading-6 text-slate-600 sm:text-lg sm:leading-7">
              Your Career Map is free and needs no account. Create one to save your map and unlock the paid tools
              that build the proof, one short tutor session at a time.
            </p>
          </div>
          <ol className="grid gap-2 text-sm text-slate-700 sm:grid-cols-3 sm:gap-3">
            <li className="rounded-xl border border-slate-200 bg-white/80 px-4 py-3 shadow-sm sm:rounded-2xl sm:p-4">
              <span className="block text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">1. Map</span>
              <span className="mt-1 block font-medium text-slate-900">See the AI roles your experience maps to.</span>
            </li>
            <li className="rounded-xl border border-slate-200 bg-white/80 px-4 py-3 shadow-sm sm:rounded-2xl sm:p-4">
              <span className="block text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">2. Learn</span>
              <span className="mt-1 block font-medium text-slate-900">Close one skill gap at a time with your tutor.</span>
            </li>
            <li className="rounded-xl border border-slate-200 bg-white/80 px-4 py-3 shadow-sm sm:rounded-2xl sm:p-4">
              <span className="block text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">3. Prove</span>
              <span className="mt-1 block font-medium text-slate-900">Turn each session into work you can show.</span>
            </li>
          </ol>
        </section>
        )}

        <div className="flex flex-col items-center">
          {/* Reserve the widget's height so the page doesn't jump when Clerk mounts. */}
          <div className="flex min-h-[540px] w-full max-w-[400px] justify-center">
          <SignUp
            routing="path"
            path="/sign-up"
            forceRedirectUrl={forceRedirectUrl}
            fallbackRedirectUrl={fallbackRedirect}
            appearance={{
              baseTheme: clerkSimple,
              variables: {
                colorPrimary: "#10b981",
                colorBackground: "#f8fafc",
                colorInputBackground: "#ffffff",
                colorText: "#0f172a",
                colorTextSecondary: "#475569",
              },
            }}
          />
          </div>
          <p className="mt-4 max-w-[400px] text-center text-xs leading-5 text-slate-600" data-testid="sign-up-legal">
            By creating an account you agree to the{" "}
            <a href="/terms" className="font-medium text-emerald-700 underline">Terms</a> and{" "}
            <a href="/privacy" className="font-medium text-emerald-700 underline">Privacy Policy</a>.
          </p>
        </div>
        <AuthPageTracking mode="sign-up" />
        <AuthWidgetFallback mode="sign-up" />
      </div>
    </main>
  );
}
