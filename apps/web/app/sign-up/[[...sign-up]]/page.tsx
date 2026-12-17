import styles from "@/app/auth-studio.module.css";
import { StudioPrint } from "@/components/studio-print";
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
const fallbackRedirect = "/workspace";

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
  const careerReturn = forceRedirectUrl === "/?signedin=1";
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
    fromValue === "practice" ? (
      <section data-testid="practice-signup">
        <span className={styles.eyebrow}>Free workspace · No card</span>
        <h1>Keep your brief private.</h1>
        <p>Sign up to save your work across devices. You can keep practicing for free without an account.</p>
        <p><a href="/practice">Back to free practice</a></p>
        <div className={styles.art}><StudioPrint kind="course" /></div>
      </section>
    ) : fromValue === "model_lab" || fromValue === "workspace" ? (
      <section>
        <span className={styles.eyebrow}>Your free workspace</span>
        <h1>Pick up where you left off.</h1>
        <p>Save your projects across devices. Your drafts and samples stay private. You choose what goes on your portfolio.</p>
        <div className={styles.art}><StudioPrint kind="course" /></div>
      </section>
    ) : fromValue === "pricing" ? (
      <SignUpPricingPanel plan={planValue} />
    ) : null;

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <a href="/" className={styles.brand} data-testid="sign-up-home-link" aria-label={`${BRAND_NAME} home`}>
          <img src="/assets/branding/logo-mark.svg" alt="" width={34} height={34} />
          {BRAND_NAME}
        </a>
        <div className={styles.columns}>
          <div className={styles.intro}>
            {careerReturn ? (
              <section>
                <span className={styles.eyebrow}>Free account · No card needed</span>
                <h1>Save your applications.</h1>
                <p>Keep your drafts and interview notes together. You can choose which searches to save and whether to get job emails.</p>
                <div className={styles.art}><StudioPrint kind="route" /></div>
              </section>
            ) : offerPanel ? offerPanel : fromMap ? <SignUpMapPanel /> : fromAssessment ? (
              <section>
                <span className={styles.eyebrow}>AI-readiness score</span>
                <h1>Your score is saved. Now raise it.</h1>
                <p>Use a tutor session to practice the skill your assessment flagged. Put the result in your portfolio and track how your score changes.</p>
                <div className={styles.art}><StudioPrint kind="course" /></div>
              </section>
            ) : (
              <section>
                <span className={styles.eyebrow} data-testid="sign-up-price-line">Free Career Map and practice · No card</span>
                <h1>Keep your next step in sight.</h1>
                <p>Your <a href="/map" className="underline">Career Map</a> is free and needs no account. Create one to save your map. Save your practice briefs privately and pick up where you left off.</p>
                <div className={styles.art}><StudioPrint kind="route" /></div>
              </section>
            )}
          </div>
          <div className={styles.widget}>
            <div className={styles.mount}>
              <AuthWidgetFallback mode="sign-up" />
          <SignUp
            routing="path"
            path="/sign-up"
            forceRedirectUrl={forceRedirectUrl}
            {...(careerReturn ? {
              signInUrl: "/sign-in?redirect_url=%2F%3Fsignedin%3D1",
              signInForceRedirectUrl: forceRedirectUrl,
            } : {})}
            fallbackRedirectUrl={fallbackRedirect}
            appearance={{
              baseTheme: clerkSimple,
              variables: {
                colorPrimary: "#2245e8",
                colorBackground: "#ffffff",
                fontFamily: '"DM Sans", Arial, sans-serif',
                borderRadius: "0.7rem",
                colorInputBackground: "#ffffff",
                colorText: "#13172b",
                colorTextSecondary: "#4a5268",
              },
            }}
          />
            </div>
            <p className={styles.legal} data-testid="sign-up-legal">
              By creating an account you agree to the{" "}
              <a href="/terms">Terms</a> and{" "}
              <a href="/privacy">Privacy Policy</a>.
            </p>
          </div>
        </div>
        <AuthPageTracking mode="sign-up" />
      </div>
    </main>
  );
}
