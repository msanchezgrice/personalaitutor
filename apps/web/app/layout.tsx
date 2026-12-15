import type { Metadata } from "next";
import { InteractionTracker } from "@/components/interaction-tracker";
import { FB_PIXEL_PAGEVIEW_SNIPPET } from "@/lib/fb-pixel";
import { headers } from "next/headers";
import { NavigationSession } from "@/components/remap/navigation-client";
import { ClerkProvider } from "@clerk/nextjs";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import { AuthCompletionTracker } from "@/components/auth-completion-tracker";
import {
  BRAND_NAME,
  BRAND_DOMAIN,
  BRAND_X_HANDLE,
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_OG_IMAGE_WIDTH,
  getSiteUrl,
} from "@/lib/site";
import { attributionCaptureScript } from "@/lib/attribution";
import { buildGoogleTagInitScript } from "@/lib/google-ads";
import { themeBootScript } from "@/lib/theme-script";
import { LEARNER_SITE_HEADER } from "@/lib/learner-sites";
import { versionedAsset } from "@/lib/static-assets";
import { adTagsAllowed, buildAsyncScriptLoader, guardAdTagScript } from "@/lib/privacy-signals";
import { buildPosthogInitScript } from "@/lib/posthog-init";
import "./remap.css";
import "./globals.css";
import "./tailwind.css";
import { DashboardSkeleton } from "@/components/dashboard-skeleton";
const appBaseUrl = getSiteUrl();
const facebookAppId = process.env.FACEBOOK_APP_ID?.trim() || process.env.NEXT_PUBLIC_FACEBOOK_APP_ID?.trim();
const defaultOgImageUrl = `${appBaseUrl}${DEFAULT_OG_IMAGE_PATH}`;
const fbPixelId = process.env.NEXT_PUBLIC_FB_PIXEL_ID?.trim() || "";
const googleAdsTagId = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID?.trim() || process.env.NEXT_PUBLIC_GOOGLE_ADS_TAG_ID?.trim() || "";
const googleTagBootstrapId = process.env.NEXT_PUBLIC_GOOGLE_TAG_ID?.trim() || "";
const gaMeasurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || "";
// One gtag.js loader covers every destination; prefer the GT container id.
const googleTagLoaderId = googleTagBootstrapId || googleAdsTagId || gaMeasurementId;
const linkedinPartnerId = process.env.NEXT_PUBLIC_LINKEDIN_PARTNER_ID?.trim() || "";
const xPixelId = process.env.NEXT_PUBLIC_X_PIXEL_ID?.trim() || process.env.NEXT_PUBLIC_TWITTER_PIXEL_ID?.trim() || "";
const posthogProjectApiKey = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim() || "";
const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim() || "https://us.i.posthog.com";

const FONT_AWESOME_CSS = "/fonts/fa/css/all.min.css";
const iconFontLoaderScript = `(function(){var l=document.createElement("link");l.rel="stylesheet";l.href=${JSON.stringify(FONT_AWESOME_CSS)};document.head.appendChild(l);})();`;

const posthogInitScript = posthogProjectApiKey ? buildPosthogInitScript(posthogProjectApiKey, posthogHost) : "";
const disableClerkForPrototypeInLocalDev =
  process.env.NODE_ENV === "development" &&
  (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim().startsWith("pk_live_") ?? false);
const clerkLocalization = {
  signIn: {
    start: {
      title: `Sign in to ${BRAND_NAME}`,
      subtitle: "Welcome back! Please sign in to continue",
    },
  },
  signUp: {
    start: {
      title: `Create your ${BRAND_NAME} account`,
      subtitle: "Use social login for the fastest setup",
    },
  },
};

function buildFbPixelScript(pixelId: string) {
  if (!pixelId) return "";
  const safeId = JSON.stringify(pixelId);
  return `
!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', ${safeId});
${FB_PIXEL_PAGEVIEW_SNIPPET}
`;
}

// Ad tags are skipped for Global Privacy Control browsers (lib/privacy-signals.ts).
const fbPixelScript = guardAdTagScript(buildFbPixelScript(fbPixelId));

const googleTagInitScript = guardAdTagScript(
  (googleTagLoaderId
    ? buildAsyncScriptLoader(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(googleTagLoaderId)}`)
    : "") +
    buildGoogleTagInitScript({
      bootstrapId: googleTagBootstrapId,
      adsId: googleAdsTagId,
      gaMeasurementId,
    }),
);

function buildLinkedInInsightScript(partnerId: string) {
  if (!partnerId) return "";
  const safePartnerId = JSON.stringify(partnerId);
  return `
window._linkedin_data_partner_ids = window._linkedin_data_partner_ids || [];
window._linkedin_data_partner_ids.push(${safePartnerId});
(function(l){
if (l.linkedin_insight_tag) return;
var s = document.getElementsByTagName("script")[0];
var b = document.createElement("script");
b.type = "text/javascript"; b.async = true;
b.src = "https://snap.licdn.com/li.lms-analytics/insight.min.js";
s.parentNode.insertBefore(b, s);
})(window);
`;
}

function buildXPixelScript(pixelId: string) {
  if (!pixelId) return "";
  const safePixelId = JSON.stringify(pixelId);
  return `
!function(e,t,n,s,u,a){
e.twq||(s=e.twq=function(){s.exe?s.exe.apply(s,arguments):s.queue.push(arguments);},
s.version='1.1',s.queue=[],u=t.createElement(n),u.async=!0,u.src='https://static.ads-twitter.com/uwt.js',
a=t.getElementsByTagName(n)[0],a.parentNode.insertBefore(u,a));
}(window,document,'script');
twq('config', ${safePixelId});
`;
}

const linkedinInsightScript = guardAdTagScript(buildLinkedInInsightScript(linkedinPartnerId));
const xTrackingScript = guardAdTagScript(buildXPixelScript(xPixelId));

export const metadata: Metadata = {
  metadataBase: new URL(appBaseUrl),
  applicationName: BRAND_NAME,
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/assets/branding/logo-mark.svg?v=2", type: "image/svg+xml" },
    ],
    apple: "/assets/branding/apple-touch-icon.png",
  },
  title: {
    default: `${BRAND_NAME} | Find your next job title`,
    template: "%s",
  },
  description: "Match your experience to four job titles with a free Career Map, then learn AI skills and build projects you can share.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: `${BRAND_NAME} | Find your next job title`,
    description: "Find four job titles that fit your experience. Build AI skills and a portfolio to show your work.",
    siteName: BRAND_NAME,
    locale: "en_US",
    type: "website",
    url: "/",
    images: [{
      url: defaultOgImageUrl,
      secureUrl: defaultOgImageUrl,
      width: DEFAULT_OG_IMAGE_WIDTH,
      height: DEFAULT_OG_IMAGE_HEIGHT,
      alt: DEFAULT_OG_IMAGE_ALT,
      type: "image/png",
    }],
  },
  twitter: {
    card: "summary_large_image",
    site: BRAND_X_HANDLE,
    creator: BRAND_X_HANDLE,
    title: `${BRAND_NAME} | Find your next job title`,
    description: "Find four job titles that fit your experience. Build AI skills and a portfolio to show your work.",
    images: [defaultOgImageUrl],
  },
  // No og:* or twitter:image entries here: `other` is inherited by every page
  // and printed before the page's own tags, so a default image listed here
  // became the first twitter:image on map, profile and post pages and replaced
  // their own share image on X, Slack and iMessage.
  other: {
    ...(facebookAppId ? { "fb:app_id": facebookAppId } : {}),
  },
  keywords: [
    "AI tutor",
    "AI skills",
    "AI assessment",
    "AI portfolio",
    "talent marketplace",
    BRAND_DOMAIN,
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const requestHeaders = await headers();
  const pathname = requestHeaders.get("x-pathname") ?? "";
  const showAdTags = adTagsAllowed(requestHeaders);
  // Learner subdomains ({handle}.myaiskilltutor.app) serve public pages only and are
  // not a Clerk domain, so the client Clerk script is left off there (proxy.ts sets the header).
  const isLearnerSite = Boolean(requestHeaders.get(LEARNER_SITE_HEADER));
  const shouldDisableClerk =
    isLearnerSite || (disableClerkForPrototypeInLocalDev && pathname.startsWith("/chat-onboarding-prototype"));
  const needsIconFont = pathname.startsWith("/onboarding") || pathname.startsWith("/dashboard");
  const usesLegacyIcons = /^\/(chat-onboarding-prototype)(\/|$)/.test(pathname);

  const usesLegacyStyles = needsIconFont || usesLegacyIcons || /^\/sign-(in|out|up)(\/|$)/.test(pathname);

  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script id="attribution-capture" dangerouslySetInnerHTML={{ __html: attributionCaptureScript }} />
        <script id="theme-boot" dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        {posthogInitScript ? (
          <script id="posthog-init" dangerouslySetInnerHTML={{ __html: posthogInitScript }} />
        ) : null}
        {showAdTags && fbPixelScript ? (
          <script id="fb-pixel" dangerouslySetInnerHTML={{ __html: fbPixelScript }} />
        ) : null}
        {showAdTags && googleTagInitScript ? (
          <script id="google-ads-tag" dangerouslySetInnerHTML={{ __html: googleTagInitScript }} />
        ) : null}
        {showAdTags && linkedinInsightScript ? (
          <script id="linkedin-insight" dangerouslySetInnerHTML={{ __html: linkedinInsightScript }} />
        ) : null}
        {showAdTags && xTrackingScript ? (
          <script id="x-pixel" dangerouslySetInnerHTML={{ __html: xTrackingScript }} />
        ) : null}
        <link rel="preload" href="/fonts/dm-sans.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/bricolage-grotesque.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        {usesLegacyStyles ? (
          <link id="app-shared-stylesheet" rel="stylesheet" href={versionedAsset("/styles.css")} fetchPriority="high" />
        ) : null}
        {needsIconFont ? (
          <link rel="stylesheet" href={FONT_AWESOME_CSS} />
        ) : usesLegacyIcons ? (
          <script id="icon-font-loader" dangerouslySetInnerHTML={{ __html: iconFontLoaderScript }} />
        ) : null}
      </head>
      <body suppressHydrationWarning>
        <InteractionTracker />
        <div data-shell-loader="1" aria-hidden="true">
          {pathname.startsWith("/dashboard") ? <DashboardSkeleton /> : <div className="first-paint-bar" />}
        </div>
        {showAdTags && fbPixelId ? (
          <noscript>
            <img
              height="1"
              width="1"
              style={{ display: "none" }}
              src={`https://www.facebook.com/tr?id=${encodeURIComponent(fbPixelId)}&ev=PageView&noscript=1`}
              alt=""
            />
          </noscript>
        ) : null}
        {showAdTags && linkedinPartnerId ? (
          <noscript>
            <img
              height="1"
              width="1"
              style={{ display: "none" }}
              src={`https://px.ads.linkedin.com/collect/?pid=${encodeURIComponent(linkedinPartnerId)}&fmt=gif`}
              alt=""
            />
          </noscript>
        ) : null}
        {shouldDisableClerk ? (
          <>
            {children}
            <SpeedInsights />
            <Analytics />
          </>
        ) : (
          <ClerkProvider localization={clerkLocalization} signInUrl="/sign-in" signUpUrl="/sign-up">
            <AuthCompletionTracker />
            <NavigationSession signedIn={Boolean(requestHeaders.get("x-user-id"))}>{children}</NavigationSession>
            <SpeedInsights />
            <Analytics />
          </ClerkProvider>
        )}
      </body>
    </html>
  );
}
