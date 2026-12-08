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

  return (
    <main className="min-h-screen bg-[#eef3f2] text-[#0f172a] flex items-center justify-center px-6 py-10">
      <div className="w-full flex flex-col items-center">
        <a href="/" className="mb-6 inline-flex items-center gap-2.5 text-slate-900" aria-label={`${BRAND_NAME} home`}>
          <img src="/assets/branding/logo-mark.svg" alt="" width={32} height={32} className="h-8 w-8" />
          <span className="font-[Outfit] text-lg font-semibold tracking-tight">{BRAND_NAME}</span>
        </a>
        {/* Reserve the widget's height so the page doesn't jump when Clerk mounts. */}
        <div className="flex min-h-[440px] w-full max-w-[400px] justify-center">
        <SignIn
          routing="path"
          path="/sign-in"
          forceRedirectUrl={forceRedirectUrl}
          fallbackRedirectUrl="/dashboard/"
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
        <AuthPageTracking mode="sign-in" />
        <AuthWidgetFallback mode="sign-in" />
      </div>
    </main>
  );
}
