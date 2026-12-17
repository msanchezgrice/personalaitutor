import {
  LEGAL_OPERATING_STATE,
  LEGAL_LAST_UPDATED,
  LEGAL_OPERATOR_NAME,
  LEGAL_SITE_URL,
  contactLink,
  type LegalDocument,
  type LegalSection,
} from "@/components/legal/legal-types";

/**
 * Privacy Policy content. Every statement about data here was checked
 * against the code on 2026-11-26 and again on 2026-12-08 (annual plan,
 * "Manage billing", ad events); when the code changes,
 * change this too.
 * Where each fact comes from:
 *  - career map: app/api/career-map/*, lib/career-map/* (input_text, email,
 *    ip_hash, visitor_id, the mast_cm cookie, extract route stores nothing)
 *  - accounts and billing: Clerk, lib/stripe-server.ts (Stripe Checkout and
 *    the billing portal), app/api/onboarding/resume-upload (private bucket)
 *  - Proof Studio: lib/proof/*, lib/voice-model/*, lib/build-log/*
 *  - directory: runtimeListTalent in lib/runtime.ts (published profiles only)
 *  - social: app/api/auth/{linkedin,x}/callback (no tokens are stored)
 *  - analytics and ads: app/layout.tsx, lib/analytics.ts, lib/ad-conversions.ts,
 *    app/api/analytics/conversion, lib/billing-conversion-relay.ts, and the
 *    event table in thoughts/shared/research/2026-11-26-ad-events.md
 *  - GPC opt-out: lib/privacy-signals.ts
 */

/** Ad and measurement partners whose tags are live today. Tests pin this list. */
export const PRIVACY_AD_PARTNERS = ["Meta", "Google"] as const;

/**
 * Contact-lookup disclosure (third-party email lookups are disabled).
 */
export const CONTACT_ENRICHMENT_SECTION: LegalSection = {
  id: "contact-enrichment",
  title: "No third-party contact lookups on your email",
  blocks: [
    {
      kind: "p",
      text: "When you save a career map by email, or create an account, we do not send your email address to external contact-lookup or data-broker providers.",
    },
    {
      kind: "p",
      text: "When you save a career map without an account, we use your email to send your map link and, only if you request it, one extra practice task. If you create an account, we also use your email to sign you in and to send the product emails described in the Emails we send section below (such as weekly progress emails, trial reminders, and checkout reminders). We do not sell your email or résumé text.",
    },
    {
      kind: "p",
      text: [
        "If you want us to delete your email address or any career map records we hold, email ",
        contactLink,
        " from that address. We respond and delete those details within 30 days.",
      ],
    },
  ],
};

const sections: LegalSection[] = [
  {
    id: "who-we-are",
    title: "Who we are",
    blocks: [
      {
        kind: "p",
        text: `${LEGAL_OPERATOR_NAME} ("we", "us") runs the website at ${LEGAL_SITE_URL} and the services on it. We operate from ${LEGAL_OPERATING_STATE}, USA.`,
      },
      {
        kind: "p",
        text: ["This policy explains what we collect, why, who else gets it, and what you can do about it. Questions go to ", contactLink, "."],
      },
    ],
  },
  {
    id: "job-search",
    title: "Job searches and application drafts",
    blocks: [
      {
        kind: "list",
        items: [
          "We use your experience, pay preferences, location and answers to compare openings. We send search terms and the search area to listing providers. We send application details and job information to OpenAI to check fit and draft your materials.",
          "We save job records, application drafts, edits and application status in our database. Your browser also keeps work in progress, including interview notes. Signing in can move guest applications from that browser to your account.",
          "Saved searches include titles, location, distance, skills, pay preferences and qualification answers. You can move a search from your browser to your account for daily checks. You can pause or remove it under Saved searches.",
          "If you opt in to job alerts, we use your verified account email to let you know about new openings. You can stop these alerts under Saved searches or use the unsubscribe link in the email.",
          "You decide what to send when you apply on an employer’s site. The employer receives what you enter there.",
        ],
      },
    ],
  },
  {
    id: "career-map",
    title: "The free career map",
    blocks: [
      {
        kind: "p",
        text: "You can draw a career map without an account. You paste your résumé, upload a résumé file, or describe a past job.",
      },
      {
        kind: "list",
        items: [
          "The text you submit is stored in our database with the map. We send it to OpenAI to generate the map.",
          "When you submit the workspace quiz, we save your role, experience range, goal, focus, answers and suggested lesson with your map. These details help us tailor your first project and evaluate the suggestions. Deleting the map deletes its quiz record. Quiz answers are not included in the shared map view.",
          "Guest projects, tutor history and writing samples stay in this browser until you save to an account. Signed-in work is saved privately to your account. Asking for tutor feedback sends your question and draft for processing. Only work you choose to publish is displayed publicly.",
          "If you upload a file, we read it in memory on our server to pull out the text, and send the text back to your browser so you can check it. We do not store the file itself. Only the text you then submit is stored.",
          "The map is stored with a private link. Anyone who has the link can open the map, so share it only with people you choose. Map links are not listed in our sitemap and we ask search engines not to index them.",
          "Cookies named mast_cm and mast_cm_owner remember your latest career map and ownership key for 30 days so only the browser that created it can save an email or delete the map.",
          "You can delete your career map and stored résumé text at any time from your map page.",
          "To stop abuse, we limit how many maps can be drawn from one network address. We do not store your IP address for this. We store a salted hash of it (a scrambled value that cannot easily be turned back into the address). File uploads are limited the same way, in memory only.",
          "Free practice remembers your next exercise in this browser. When you choose to save, we may hold your brief in this tab while you sign in and store it privately in your account. You can delete saved briefs in practice. If you ask for an AI suggestion, we send that draft to OpenAI. Use fictional details only.",
          "We also store a random visitor id from your browser with the map, so we can count how people move through the site.",
        ],
      },
      {
        kind: "p",
        text: 'If you ask us to email your map, we store your email address with the map and send it through our email provider Resend, without looking up third-party contact details. You can ask for one extra task by email and unsubscribe from the link in the message. If you sign in using the same browser, your map can be attached to your account.',
      },
      {
        kind: "p",
        text: "Please only submit your own résumé, or text you have permission to share. Remove details you do not want stored, such as your phone number or home address, before you submit.",
      },
    ],
  },
  {
    id: "assessment",
    title: "The AI readiness assessment",
    blocks: [
      {
        kind: "p",
        text: "You can take the assessment without an account. We store your answers, the details you give us (for example your job title, years of experience, goals, a LinkedIn profile link or résumé text if you add them), and the score and report we generate. Answers are sent to OpenAI to write the report.",
      },
      {
        kind: "p",
        text: "If you give us your email address, we store it and email you your report through Resend. If you create an account, the assessment is attached to it.",
      },
    ],
  },
  {
    id: "accounts",
    title: "Your account and the paid plan",
    blocks: [
      {
        kind: "list",
        items: [
          "Sign-in is handled by Clerk. Clerk receives your email address, your name, and your profile picture if you sign in with a social account. We keep your name, email address and a profile record in our database.",
          "During onboarding we store what you tell us, such as your current situation (for example employed, student or between jobs), your goals, the tools you use, a LinkedIn profile link, and a résumé file if you upload one. Onboarding résumé files are kept in private file storage, not on a public page.",
          "Payments are handled by Stripe. You enter your card details on Stripe's own checkout page, so your card number never reaches our servers. We store your Stripe customer id, which option you chose (monthly or yearly), your subscription status and dates, whether it is set to cancel, and what Stripe tells us about your payments.",
          'The "Manage billing" button in your dashboard opens your billing page at Stripe, where you can cancel or change your plan. Stripe handles what you do there and tells us the result.',
        ],
      },
    ],
  },
  {
    id: "proof-studio",
    title: "Proof Studio and public pages",
    blocks: [
      {
        kind: "p",
        text: "Proof Studio is part of the paid plan. It stores what you write and upload to it: your proof site content, the writing samples you give your voice model, and your build log posts and drafts.",
      },
      {
        kind: "list",
        items: [
          "Your writing samples are stored and sent to OpenAI when your voice model is tuned and each time it runs, including when you or a visitor compare it with the untuned model.",
          "If you train a model in Model Lab, your writing samples are sent to OpenAI to prepare training examples and to River to train your model. River stores the trained model weights for your account.",
          "Nothing in Proof Studio is public until you publish it. What you publish is public at /u/{your handle}: anyone can read it, search engines can index it, and we list published pages in our sitemap.",
          "When you publish your site, your profile also appears in our employer talent directory, with your name, photo, role, top skills and tools, and the situation you chose in onboarding (for example Employed or Student). Unpublish your site to take both down.",
          "If you publish your voice model, visitors can give it a task and read what it writes. We store each visitor's task with a salted hash of their IP address, to limit use. A published voice model can repeat facts from your writing samples in new words. Do not include anything in your samples that you would not want a stranger to read.",
          "If an employer contacts you through the directory, we store the employer's name, email address and message.",
        ],
      },
    ],
  },
  {
    id: "learning",
    title: "Learning, tutor chats and social posts",
    blocks: [
      {
        kind: "list",
        items: [
          "Your weekly plan, progress, tutor chats and daily news picks are stored with your account. Tutor chat messages are sent to OpenAI to write the replies.",
          "If you connect LinkedIn or X, we store that the account is connected and a label for it (your name or email address on that site). We may copy your LinkedIn name and profile picture to your profile. We do not store your LinkedIn or X access tokens, and we do not post for you: when you share a draft, we open the site's own post box and you post it yourself.",
        ],
      },
    ],
  },
  {
    id: "ai",
    title: "How we use AI",
    blocks: [
      {
        kind: "p",
        text: "We use OpenAI's API to draw career maps, write assessment reports, run the tutor, draft proof site and build log text, and tune and run voice models. The text needed for each task is sent to OpenAI, which processes it under its API terms. We do not use your content to train our own models.",
      },
      {
        kind: "p",
        text: "AI output can be wrong. A career map and the titles in it are suggestions to think with, not a job offer or a prediction that you will be hired.",
      },
    ],
  },
  {
    id: "mcp",
    title: "Job-title server for AI assistants",
    blocks: [
      {
        kind: "p",
        text: [
          "Our ",
          { text: "job-title server", href: "/mcp" },
          " lets AI assistants such as Claude and ChatGPT look up our public job catalog. It is read-only and needs no account. We do not store or log the job titles or background text an assistant sends to it. To limit abuse, we keep a scrambled form of the caller's network address in memory for about a minute. Our hosting provider keeps its usual request logs.",
        ],
      },
    ],
  },
  {
    id: "emails",
    title: "Emails we send",
    blocks: [
      {
        kind: "p",
        text: "We send email through Resend. Besides the emails you ask for (a map link, an assessment report), account holders get product emails: for example a welcome email, weekly progress emails, reminders to finish starting a trial, and emails if you stop using the product. When you request a project link, you can also choose reminders after 24 and 48 hours of inactivity. You can turn them off in your workspace. Resend records delivery, uses a small image to measure opens and redirects email links to measure clicks. We use tagged links to see whether you return to your project.",
      },
      {
        kind: "p",
        text: ["To stop product emails, email ", contactLink, " from your account address."],
      },
    ],
  },
  CONTACT_ENRICHMENT_SECTION,
  {
    id: "analytics",
    title: "Analytics",
    blocks: [
      {
        kind: "list",
        items: [
          "PostHog records the pages you visit, the buttons you click and product events we define (for example \"map started\"). It uses a cookie and your browser's local storage. When you are signed in, we tell PostHog your account id, name and email address so we can see how accounts use the product.",
          "Vercel Web Analytics and Speed Insights measure page views and how fast pages load.",
          "We record feature use, screen visits, quiz progress, choices, button clicks and field changes with a random visitor id and campaign details. Click and field change events identify the control without copying the text you typed. We use this information to see where people get stuck.",
          "When you first arrive, we save how you found us (campaign tags in the link such as utm_source, ad click ids such as gclid or fbclid, the referring site and the first page you saw) in a cookie and in local storage for 30 days. If you create an account, we copy it to your profile.",
        ],
      },
      {
        kind: "p",
        text: "These tools record the address of the page you are on. On a career map page, that address is the map's private link. Our own step counts replace the private part of the link with a placeholder, but page-view tools may record the full address.",
      },
    ],
  },
  {
    id: "advertising",
    title: "Advertising",
    blocks: [
      {
        kind: "p",
        text: "We advertise on Meta (Facebook and Instagram) and Google, and use their tools to measure whether our ads work. Unless your browser sends Global Privacy Control (see the next sections), this is what they receive:",
      },
      {
        kind: "list",
        items: [
          "The Meta Pixel and the Google tag (Google Ads and Google Analytics) load in your browser and can set their own cookies. They record which of our pages you visit.",
          "Career map pages are different, because their address holds the map's private link. On those pages the Meta Pixel sends nothing; instead our server tells Meta that a map page was viewed, with the private part of the address replaced by a placeholder. The Google tag also gets the address with the private part replaced.",
          "When you view our home page, your browser and our server tell Meta.",
          "When a career map is generated, your browser and our server send Meta a Lead event, and we report a lead to Google.",
          "Our Meta Pixel may also report when you start a workspace project, save your first draft on a device or publish a portfolio. The events do not include your answers or project contents.",
          "When you save your email address on a career map, or click the sign-up button on a map, our server sends Meta a custom event saying so. Your email address is not sent with it.",
          "When you create an account, start checkout, purchase a 90-day pass (Purchase, $99), or start a monthly free trial (sent as StartTrial, with no amount), your browser and our server tell Meta, and we tell Google.",
          "When you start onboarding, start or finish the AI readiness assessment, or finish onboarding, we tell Meta the same way. Finishing the assessment is also reported to Google as a lead.",
          "When our server reports a step to Meta, it includes your IP address, browser type, the page address (with any map link replaced) and the Meta cookie ids in your browser. When it reports a step to Google, it includes the Google ad click id, and only if you arrived from a Google ad.",
          "When your payment goes through (either your $99 one-time pass or your first recurring payment), our server tells Meta about the purchase (Purchase, plus Subscribe for recurring plans), with the amount and a hashed (scrambled) copy of your email address and account id, so Meta can match it to an ad. If you arrived from a Google ad, we tell Google about the purchase with the ad click id. This is the only ad event that carries your email address, and only in hashed form.",
          "No résumé text, map content, map id or map link is sent in any ad event.",
        ],
      },
      {
        kind: "p",
        text: "Meta and Google can combine this with what they know about you from other sites and apps, and use it to show you ads. Their own privacy policies cover what they do with it.",
      },
    ],
  },
  {
    id: "selling-and-sharing",
    title: "Selling and sharing your information",
    blocks: [
      {
        kind: "p",
        text: "We do not sell your personal information for money.",
      },
      {
        kind: "p",
        text: 'Some laws, including California\'s, treat letting ad companies collect information on our site for targeted advertising as "sharing" personal information, and in some cases as a "sale", even when no money changes hands. Our use of the Meta and Google tools described above can count as that. You can opt out as described in the next section.',
      },
    ],
  },
  {
    id: "ads-opt-out",
    title: "How to opt out of ad tracking",
    blocks: [
      {
        kind: "p",
        text: "We honour Global Privacy Control (GPC), a setting in some browsers (for example Firefox, Brave and DuckDuckGo) and browser extensions that tells sites you opt out of sale and sharing. When your browser sends it:",
      },
      {
        kind: "list",
        items: [
          "we do not load the Meta Pixel or the Google tag (Google Ads and Google Analytics), or any LinkedIn or X ad tag, on our pages;",
          "our server does not send Meta or Google any of the events above that start in your browser, such as page views, map events, sign-up, checkout and trial events.",
        ],
      },
      {
        kind: "p",
        text: "GPC does not switch off PostHog or Vercel Analytics, which we use to run and improve the product, not for advertising.",
      },
      {
        kind: "p",
        text: [
          "GPC cannot reach the purchase report described above, because our server sends it after Stripe confirms a payment, not from your browser. To object to it, email ",
          contactLink,
          " from your account address.",
        ],
      },
      {
        kind: "p",
        text: "You can also block third-party cookies or clear cookies in your browser settings, and use the ad settings that Meta and Google offer. We do not have a cookie banner.",
      },
    ],
  },
  {
    id: "service-providers",
    title: "Who else receives your information",
    blocks: [
      {
        kind: "p",
        text: "We use these companies to run the service. They handle your information for us:",
      },
      {
        kind: "list",
        items: [
          "Vercel: hosts the website.",
          "Supabase: our database and private file storage.",
          "Clerk: sign-in and accounts.",
          "Stripe: payments and the billing page behind \"Manage billing\".",
          "OpenAI: the AI features described above.",
          "River: training Model Lab models and storing the trained model weights.",
          "Resend: sending email.",
          "PostHog and Vercel: analytics.",
        ],
      },
      {
        kind: "p",
        text: "Meta and Google receive information for advertising as described above. We may also disclose information if the law requires it, to protect people or our service from fraud or harm, or as part of a sale or merger of our business, in which case this policy keeps applying to it.",
      },
    ],
  },
  {
    id: "cookies",
    title: "Cookies and browser storage",
    blocks: [
      {
        kind: "list",
        items: [
          "The __Host-studio cookie contains a random guest key for your job searches and applications. It lasts up to 30 days and clears when your guest work is linked to your account.",
          "mast_cm and mast_cm_owner: remember your latest career map and ownership key for 30 days so only the browser that created it can save or delete it.",
          "ai_tutor_attribution_v1: how you found us, for 30 days (also kept in local storage).",
          "A random visitor id in local storage, for our own step counts.",
          "Clerk's cookies: keep you signed in.",
          "PostHog's cookie and local storage: analytics.",
          "Meta and Google cookies: advertising, set by their tags unless your browser sends GPC.",
          "Session storage: holds text you typed on the home page until the map page picks it up.",
        ],
      },
    ],
  },
  {
    id: "retention",
    title: "How long we keep information",
    blocks: [
      {
        kind: "p",
        text: "We keep résumé text, career maps and email addresses until you delete your map from the map page or ask us to delete your account and records.",
      },
      {
        kind: "p",
        text: "Payment records may be kept longer where tax or accounting rules require it. Companies we work with may keep copies for a time under their own policies.",
      },
    ],
  },
  {
    id: "your-rights",
    title: "Your choices and rights",
    blocks: [
      {
        kind: "p",
        text: "You can delete any career map directly from the map page, or ask us to tell you what we hold about you, give you a copy, correct it, or delete it. You can also turn off ad tracking with Global Privacy Control. Depending on where you live, the law may give you more rights; we will honour them.",
      },
      {
        kind: "p",
        text: [
          "To ask, email ",
          contactLink,
          " from the email address in question, so we know the request is yours. For a career map, include the map link. We may ask for more to confirm it is you. We respond within 30 days.",
        ],
      },
      {
        kind: "p",
        text: "You can take your published pages down yourself at any time by unpublishing them in Proof Studio. We will not treat you differently for using your rights.",
      },
    ],
  },
  {
    id: "security",
    title: "Security",
    blocks: [
      {
        kind: "p",
        text: "We use the access controls of our providers, keep résumé files in private storage, and store IP addresses for rate limits only as salted hashes. No system is perfectly secure, and a map link works for anyone who has it, so treat it like a password you are willing to share.",
      },
    ],
  },
  {
    id: "where-data-is-processed",
    title: "Where your information is processed",
    blocks: [
      {
        kind: "p",
        text: "We are based in the United States and our providers process information in the United States and other countries. If you use the service from outside the United States, your information is transferred there.",
      },
    ],
  },
  {
    id: "children",
    title: "Children",
    blocks: [
      {
        kind: "p",
        text: ["The service is not meant for anyone under 16, and you must be 18 or older to buy the paid plan. If you think a child under 16 has given us information, email ", contactLink, " and we will delete it."],
      },
    ],
  },
  {
    id: "changes",
    title: "Changes to this policy",
    blocks: [
      {
        kind: "p",
        text: "When we change this policy we update the date at the top. If a change matters, for example a new use of your information, we will say so on the site or by email before it takes effect.",
      },
    ],
  },
  {
    id: "contact",
    title: "Contact",
    blocks: [
      {
        kind: "p",
        text: ["Email ", contactLink, ". You can also read our ", { text: "Terms of Service", href: "/terms" }, "."],
      },
    ],
  },
];

export const PRIVACY_POLICY: LegalDocument = {
  path: "/privacy",
  title: "Privacy Policy",
  metaTitle: `Privacy Policy | ${LEGAL_OPERATOR_NAME}`,
  description: `What ${LEGAL_OPERATOR_NAME} collects when you draw a career map, take the assessment or use the paid plan, who receives it, and how to see, delete or opt out.`,
  lastUpdated: LEGAL_LAST_UPDATED,
  summary: [
    "We store what you give us: résumé text, career maps, your email if you give it, and what you write in the product.",
    "We send text to OpenAI to generate maps, reports and AI replies. Uploaded résumé files on the map page are read and not stored.",
    "What you publish in Proof Studio is public. Everything else stays private, except that anyone with a map link can open that map.",
    "We use Meta and Google ad tools, which can count as \"sharing\" under some laws. We do not sell your information for money. Turn on Global Privacy Control in your browser to opt out of the ad tags.",
    "We use your email to send your career map link without third-party contact lookups; account holders also receive product emails (which you can stop any time). You can delete your map or ask us to delete your information any time.",
  ],
  sections,
};
