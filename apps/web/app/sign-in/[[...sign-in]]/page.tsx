import styles from "@/app/auth-studio.module.css";
import { StudioPortrait } from "@/components/studio-portrait";
import type { Metadata } from "next";
import { SignIn } from "@clerk/nextjs";
import { experimental__simple as clerkSimple } from "@clerk/themes";
import { BRAND_NAME, getSiteUrl } from "@/lib/site";
import { AuthPageTracking } from "@/components/auth-page-tracking";
import { AuthWidgetFallback } from "@/components/auth-widget-fallback";

export const metadata: Metadata = {
  title: `${BRAND_NAME} | Sign In`,
  robots: {
    index: false,
    follow: false,
  },
};

const fallbackRedirect = "/dashboard/";

function safeRedirect(input?: string) {
  if (!input || typeof input !== "string") return "/dashboard/";
  // "//host" and "/\\host" are read by browsers as another site, so only a single leading slash is a local path.
  if (input.startsWith("/")) return /^\/[/\\]/.test(input) ? fallbackRedirect : input;
  try {
    const url = new URL(input);
    const site = new URL(getSiteUrl());
    if (url.origin !== site.origin) return "/dashboard/";
    return `${url.pathname}${url.search}` || "/dashboard/";
  } catch {
    return "/dashboard/";
  }
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect_url?: string }>;
}) {
  const params = await searchParams;
  const forceRedirectUrl = safeRedirect(params?.redirect_url);
  const careerReturn = forceRedirectUrl === "/?signedin=1";

  return (
    <main className={`${styles.page} ${styles.signIn}`}>
      <div className={styles.wrap}>
        <a href="/" className={styles.brand} data-testid="sign-in-home-link" aria-label={`${BRAND_NAME} home`}>
          <img src="/assets/branding/logo-mark.svg" alt="" width={34} height={34} />
          {BRAND_NAME}
        </a>
        <div className={styles.columns}>
          <div className={styles.intro}>
            <h1>{careerReturn ? "Keep your search going." : "Welcome back."}</h1>
            <p>{careerReturn ? "Sign in to keep your application drafts together. You can pick up where you left off." : "Find your applications, saved searches and courses in one place."}</p>
            <StudioPortrait name="ops" className={styles.portrait} />
          </div>
          <div className={styles.widget}>
            <div className={styles.mount}>
              <AuthWidgetFallback mode="sign-in" />
        <SignIn
          routing="path"
          path="/sign-in"
          forceRedirectUrl={forceRedirectUrl}
          {...(careerReturn ? {
            signUpUrl: "/sign-up?redirect_url=%2F%3Fsignedin%3D1",
            signUpForceRedirectUrl: forceRedirectUrl,
          } : {})}
          fallbackRedirectUrl="/dashboard/"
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
          </div>
        </div>
        <AuthPageTracking mode="sign-in" />
      </div>
    </main>
  );
}
