import type { Metadata } from "next";
import { FB_PIXEL_PAGEVIEW_SNIPPET } from "@/lib/fb-pixel";
import { headers } from "next/headers";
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
import { QA_BROWSER_CHECK } from "@/lib/traffic-type";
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

function buildPosthogInitScript(apiKey: string, host: string) {
  const safeApiKey = JSON.stringify(apiKey);
  const safeHost = JSON.stringify(host);

  return `
!function(t,e){
var o,n,p,r;
e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){
function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)));};}
(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);
var u=e;
void 0!==a?u=e[a]=[]:a="posthog";
u.people=u.people||[];
u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e;};
u.people.toString=function(){return u.toString(1)+".people (stub)";};
o="capture identify alias people.set people.set_once people.unset people.increment people.append people.union people.track_charge people.clear_charges people.delete_user people.remove_group people.setPersonProperties reset";
for(n=0;n<o.split(" ").length;n++)g(u,o.split(" ")[n]);
e._i.push([i,s,a]);
},e.__SV=1);
}(document,window.posthog||[]);
window.posthog.init(${safeApiKey},{
api_host:${safeHost},
capture_pageview:true,
autocapture:true,
capture_pageleave:true,
persistence:"localStorage+cookie",
person_profiles:"identified_only"
});
if(${QA_BROWSER_CHECK}){window.posthog.register({traffic_type:"qa"});}
`;
}

const FONT_AWESOME_CSS = "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css";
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
  icons: {
    icon: "/assets/branding/logo-mark.svg",
    shortcut: "/assets/branding/logo-mark.svg",
    apple: "/assets/branding/apple-touch-icon.png",
  },
  title: {
    default: `${BRAND_NAME} | Map Your Experience to an AI-Era Job`,
    template: "%s",
  },
  description: "Your experience isn't obsolete. It's unmapped. See the AI-era job your experience fits, then build proof a hiring manager can open.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: `${BRAND_NAME} | Map Your Experience to an AI-Era Job`,
    description: "See the AI-era job your experience fits, then build proof a hiring manager can open.",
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
    title: `${BRAND_NAME} | Map Your Experience to an AI-Era Job`,
    description: "See the AI-era job your experience fits, then build proof a hiring manager can open.",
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
  const needsIconFont = pathname.startsWith("/onboarding");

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
        <link rel="icon" href="/assets/branding/logo-mark.svg" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* The icon font's woff2 files are CORS requests to cdnjs, which need their own
            connection beside the stylesheet's; open it while the stylesheet loads. */}
        <link rel="preconnect" href="https://cdnjs.cloudflare.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Outfit:wght@400;600;700;800&display=swap"
        />
        <link id="app-shared-stylesheet" rel="stylesheet" href={versionedAsset("/styles.css")} fetchPriority="high" />
        {needsIconFont ? (
          <link rel="stylesheet" href={FONT_AWESOME_CSS} />
        ) : (
          // Public pages rarely show icons: load the icon font without blocking first paint.
          <script id="icon-font-loader" dangerouslySetInnerHTML={{ __html: iconFontLoaderScript }} />
        )}
      </head>
      <body suppressHydrationWarning>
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
            {children}
            <SpeedInsights />
            <Analytics />
          </ClerkProvider>
        )}
      </body>
    </html>
  );
}
