/**
 * Copy for the landing page (`/`), from the approved design
 * `thoughts/shared/design/2026-11-25-remap/Main.dc.html`.
 *
 * Kept in one module so the page, its JSON-LD and the tests read the same
 * strings. Honesty rules: the only statistics are the two sourced ones below
 * plus the catalog line computed at render time (landing-catalog-stat.ts),
 * Maya Ortiz is a fictional example and is labelled as one wherever she appears,
 * and the voice model is described as tuned in context.
 */

export const LANDING_META_TITLE = "Find Your New Job Title for the AI Era | My AI Skill Tutor";

export const LANDING_HERO = {
  kicker: "For experienced professionals moving into AI-era work",
  titleLead: "You don't have an experience problem. You have a",
  titleAccent: "positioning problem.",
  lede: "You ran the room, built the process, or shipped the product under a title HR never called AI. Paste your résumé for a free Career Map: 4 job titles employers post, with the résumé lines behind each one and job searches for each title. Then build proof in Career Builder with guided skill modules, an interactive live proof tool, and checkable verified skill badges you earn as you complete modules.",
  formLabel: "What did you do before?",
  placeholder: "Paste your résumé or LinkedIn summary — or describe your last 2–3 jobs in plain English.",
  submitLabel: "Remap my résumé — free",
  uploadLabel: "Upload résumé (PDF or Word)",
  sampleLabel: "See a sample Career Map →",
  note: "PDF or Word. No account needed to see your map. Takes 10 to 30 seconds.",
  trustStrip: "Built for people who have run the real thing: retail districts, hotel operations, underwriting desks, dental offices, plants, front offices.",
  mapCaption: "Example: Maya, a senior marketing manager at a game studio. Her top match is still posted as Marketing Manager; the work around it changed.",
} as const;

export const LANDING_META_DESCRIPTION = LANDING_HERO.lede;

export const LANDING_FILM = {
  title: "The short version",
  summary: "Maya's studio closed. 140 applications, 0 callbacks. Then someone drew her a map.",
  note: "Maya and her studio are fictional. The film is an example of how a route gets drawn.",
  posterAlt: "Frame from the launch film: a career transit map with a green route crossing from old jobs to new jobs",
} as const;

export type LandingStat = { value: string; label: string; source: string; tone: "old" | "new" | "deep" };

/**
 * The only sourced outside statistics allowed on public pages. The landing page
 * shows the catalog line (landingCatalogStat, computed from the job-title
 * catalog at render time) between them, in place of the old 170M figure.
 */
export const LANDING_STATS: readonly LandingStat[] = [
  { value: "1 in 3", label: "U.S. game workers surveyed were laid off in the last two years.", source: "GDC State of the Game Industry 2026", tone: "old" },
  { value: "62%", label: "average pay premium for workers with AI skills.", source: "PwC 2026 Global AI Jobs Barometer", tone: "deep" },
];

export const LANDING_GAP_HEADING = "Old jobs are closing. New ones are opening. Nobody drew the map between them.";

export const LANDING_HOW_HEADING = "Remap. Polish. Show live proof.";
export const LANDING_HOW_LEDE = "Three steps that turn the work you already ran into 4 job titles employers post and live proof a hiring manager can test.";

export const LANDING_STEPS = [
  {
    title: "1. Remap",
    body: "We read what you actually ran — schedules, audits, policy workflows, operations, teams — and match it to 4 job titles employers post, quoting the résumé lines behind every card, with recent US posting counts and job searches for each title.",
    dot: "old",
  },
  {
    title: "2. Polish",
    body: "Work through guided skill modules for your target title, with an AI tutor to help you close the gaps your map names.",
    dot: "new",
  },
  {
    title: "3. Show live proof",
    body: "Publish your own public portfolio site (yourname.myaiskilltutor.app) with a working interactive live proof tool employers can actually try, plus verified skill badges anyone can check.",
    dot: "arrived",
  },
] as const;

export const LANDING_EXAMPLE = {
  heading: "Maya's translation",
  label: "Example",
  context: "Senior Marketing Manager at a game studio, 2018 to 2025.",
  // Same rows and title as EXAMPLE_CAREER_MAP (a unit test keeps them in step).
  rows: [
    { before: "Planned 4 global game launches", now: "Planning go-to-market launches" },
    { before: "Wrote player emails to 12M players", now: "Writing lifecycle email programs" },
    { before: "Grew a 90k-member Discord community", now: "Growing community and social channels" },
  ],
  newTitleLabel: "Her top match",
  newTitle: "Marketing Manager",
  cta: "Find yours",
} as const;

export const LANDING_PROOF = {
  heading: "Then we help you prove it",
  lede: "A new title on a résumé is a claim. Here is live proof a hiring manager can open, interact with, and verify without signing in.",
  liveDemoHref: "/u/demo",
  liveDemoLabel: "Try a live interactive proof tool →",
  badgeDemoHref: "/verify/demo-ai-workflow-ops",
  badgeDemoLabel: "Inspect a verified skill badge →",
  site: {
    title: "A site of your own — with a working live proof tool",
    body: "Your new title, translated skills, and an interactive proof mini-tool on your own public portfolio site (yourname.myaiskilltutor.app). Hiring managers can tweak weights, test scenarios, or paste their own CSV and run it live.",
    url: "myaiskilltutor.com/u/maya-ortiz",
    name: "Maya Ortiz",
    headline: "Marketing manager for game launches",
    bio: "I plan launches, write the emails players open and run paid campaigns, and I show the work here.",
    demoCta: "Try the live Ops Triage Analyzer demo →",
  },
  badge: {
    title: "A verified skill badge anyone can check",
    body: "When you complete a guided skill module and artifact, you earn a Verified Skill Badge anyone can check — with its own verification link, verification code, embeddable SVG, and Add to LinkedIn button.",
    url: "myaiskilltutor.com/verify/demo-ai-workflow-ops",
    skill: "AI Workflow Operations & Triage",
    issuer: "Verified by My AI Skill Tutor",
    note: "No sign-in required for hiring managers to inspect.",
    demoCta: "Open live verification page →",
  },
  model: {
    title: "A model that writes like you",
    body: "Give it samples of your writing. It learns your voice, and visitors can try it on your page next to the untuned model. The model card says exactly how it was tuned.",
    name: "maya-voice-v1",
    tunedOn: "Tuned on 24 of her launch emails",
    baseLabel: "Base model",
    baseOutput: "Exciting update coming soon!",
    tunedOutput: "Squad up. Season 4 drops Friday.",
  },
  log: {
    title: "A build log that shows the work",
    body: "Short posts about what you built this week: the prompt, the setup, what broke. Your tutor drafts from your notes; you publish and share.",
    byline: "Maya Ortiz · Build log · Week 3",
    postTitle: "I turned our launch checklist into one agent workflow",
    steps: ["Brief", "Agent drafts", "Maya reviews"],
  },
} as const;

export const LANDING_REMAPPED = {
  kicker: "Remapped",
  heading: "One new career, remapped every week",
  body: "Each week we take one job that is shrinking and draw its route: which skills carry over, what the new title is, and what to build first.",
  cta: "See every route",
} as const;

export const LANDING_TUTOR = {
  heading: "A tutor for the whole route",
  items: [
    { title: "A weekly plan for your new title", body: "Short modules that end in something you can show, in the order your route needs them." },
    { title: "An AI tutor, any hour", body: "Stuck on a step? Ask. It knows your background, your map and what you built last." },
    { title: "News for your field", body: "News chosen for your field of work." },
  ],
} as const;

/** The paid offer's one name. Every surface that shows the offer reads it from here (via CAREER_MAP_OFFER_NAME). */
const PAID_OFFER_NAME = "90-Day Career Switch";

export const LANDING_PRICING = {
  heading: "The map is free. Building the proof is one plan.",
  free: {
    title: "Career map",
    price: "Free",
    features: [
      "Your best-fit job title as employers post it, and three alternates (4 matched roles total)",
      "Quoted lines from your résumé behind every role card, plus recent US posting counts and job searches for each title",
      "The gaps to close first and a plan for your public portfolio site",
      "A private link to your map you can keep, share, or delete any time",
    ],
    cta: "Remap my résumé",
  },
  paid: {
    badge: "One payment · 90 days",
    title: PAID_OFFER_NAME,
    price: "$99",
    cadence: "one-time · no subscription · 7-day money-back guarantee",
    guaranteeNote: "Full refund on request within 7 days of purchase, no questions asked.",
    features: [
      "Your own public portfolio site (yourname.myaiskilltutor.app) with a live, interactive proof tool",
      "Verified skill badges anyone can check — add them to LinkedIn",
      "Guided skill modules + an AI coach that knows your Career Map",
      "Custom AI workflow tools tuned on your own examples + weekly build logs",
      "Keep your earned badges and read-only portfolio site live forever after 90 days",
    ],
    cta: `Get the ${PAID_OFFER_NAME} — $99`,
    ctaSignedIn: "Open Career Builder",
    note: "$99 one-time for 90 days. No auto-renewal. 7-day money-back guarantee.",
    monthlyFallback: "Prefer monthly? $49.99/mo with a 7-day trial",
  },
} as const;

export type LandingFaq = { question: string; answer: string };

export const LANDING_FAQ_HEADING = "Questions people ask first";

export const LANDING_FAQS: readonly LandingFaq[] = [
  {
    question: "Will this get me a job?",
    answer: "Nobody can promise that. What you get is a title that fits what you have actually done, and proof a hiring manager can open and check.",
  },
  {
    question: "How do you choose the new title?",
    answer: "From the work in your résumé, not from your old title. Every translated skill shows the line it came from, so you can see the reasoning and disagree with it.",
  },
  {
    question: "Is the model really trained on my work?",
    answer: "It can be. Your voice model works in context: we build a voice profile from your samples and run a base model with your examples, and its model card says so. Career Builder's hands-on AI tuning studio goes further: it trains a LoRA adapter on an open model from your samples, so the weights change, then tests it against the untuned base.",
  },
  {
    question: "Do I need to know how to code?",
    answer: "No. The routes start from marketing, design, production, QA, support and recruiting work. Your tutor walks you through each build.",
  },
  {
    question: "What happens to my résumé?",
    answer: "We use it to draw your map and nothing else. Your map is private until you choose to share the link.",
  },
];

export const LANDING_GUIDES = {
  heading: "Guides for the move",
  lede: "Free, plain-language guides on mapping what you did and showing what you can do now.",
  cta: "Browse all guides",
  /** Career-change guides first; the generic featured list fills any gap. */
  slugs: ["career-mapping-transferable-skills", "my-job-is-disappearing", "ai-skills-for-resume"],
} as const;

export const LANDING_FINAL = {
  heading: "Find your new title",
  body: "Paste your résumé and see where your experience goes next. Takes 10 to 30 seconds and costs nothing.",
  cta: "Remap my résumé — free",
} as const;
