import { CAREER_MAP_TYPICAL_TIME_SENTENCE } from "@aitutor/shared";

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
  lede: "You ran the room, built the process, or shipped the product under a title HR never called AI. Paste your résumé for a free Career Map: 4 job titles employers post, with the résumé lines behind each one and job searches for each title. Then build proof with the 90-Day Career Switch: guided skill modules, an interactive live proof tool, and checkable verified skill badges you earn as you complete modules.",
  formLabel: "What did you do before?",
  placeholder: "Paste your résumé or LinkedIn summary — or describe your last 2–3 jobs in plain English.",
  submitLabel: "Remap my résumé — free",
  uploadLabel: "Upload résumé (PDF or Word)",
  sampleLabel: "See a sample Career Map →",
  note: `PDF or Word. No account needed to see your map. ${CAREER_MAP_TYPICAL_TIME_SENTENCE}`,
  trustStrip: "Built for people who have run the real thing: retail districts, hotel operations, underwriting desks, dental offices, plants, front offices.",
  mapCaption: "Example: Maya (fictional), a senior marketing manager at a game studio. Her top match is Product Marketing Manager, a posted title that lists marketing managers as a background.",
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

export const LANDING_HOW_HEADING = "From your résumé to a page that proves it";
export const LANDING_HOW_LEDE = "The first two steps are free and need no account.";

export const LANDING_STEPS = [
  {
    title: "1. Map your work",
    body: "Paste your résumé, upload it, or describe your last job. We read what you actually did and match it to 4 job titles US employers post, quoting the lines from your résumé behind each one.",
    dot: "old",
  },
  {
    title: "2. Get the titles and the searches",
    body: "Each title comes with about how many US postings used it in the last 30 days, the date we checked, and one-click LinkedIn, Indeed and Google searches for that exact title. Your map is a private link you can keep, share or delete.",
    dot: "new",
  },
  {
    title: "3. Build the proof",
    body: "With the 90-Day Career Switch ($99 once), close the gaps your map names in short modules with an AI tutor, build a live proof tool, earn verified skill badges, and train a model on your own writing.",
    dot: "new",
  },
  {
    title: "4. Publish",
    body: "Your site at yourname.myaiskilltutor.app shows your new title and the work behind it. Your old title and how your map got there are never on it.",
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
  newTitle: "Product Marketing Manager",
  cta: "Find yours",
} as const;

export const LANDING_PROOF = {
  heading: "Then build proof a hiring manager can open",
  lede: "A title on a résumé is a claim. These are the tools you use to back it up, and what you get from each.",
  liveDemoHref: "/u/demo",
  liveDemoLabel: "Try a live interactive proof tool →",
  badgeDemoHref: "/verify/demo-ai-workflow-ops",
  badgeDemoLabel: "Inspect a verified skill badge →",
  site: {
    title: "A site at yourname.myaiskilltutor.app",
    body: "Your new title, what you built, your verified badges and your build log, on your own address. Pick a style, add generated cover pictures, and host a live tool hiring managers can try with their own data. It never shows your previous title.",
    url: "myaiskilltutor.com/u/maya-ortiz",
    name: "Maya Ortiz",
    headline: "Product Marketing Manager",
    bio: "I plan game launches, write the emails players open and run the paid campaigns.",
    demoCta: "Try the live Ops Triage Analyzer demo →",
  },
  badge: {
    title: "Badges anyone can check",
    body: "Finish a module and its project and you earn a badge with its own verification page and code, an image you can embed, and an Add to LinkedIn button. Checking it needs no sign-in.",
    url: "myaiskilltutor.com/verify/demo-ai-workflow-ops",
    skill: "AI Workflow Operations & Triage",
    issuer: "Verified by My AI Skill Tutor",
    note: "No sign-in required for hiring managers to inspect.",
    demoCta: "Open live verification page →",
  },
  model: {
    title: "A model that writes like you",
    body: "Give it 5 to 40 samples of your writing. It learns your voice in context, and if you publish it, visitors can give it a task and compare it with the untuned base model. Its model card says how it was tuned.",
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

export type LandingFeature = { name: string; body: string; href?: string };

/**
 * The compact features list under the proof mocks: what is free (no account)
 * and what the paid offer adds. The voice model (tuned in context, visitors
 * can try it) and Model Lab (a LoRA fine-tune that stays in the account) are
 * separate items on purpose.
 */
export const LANDING_FEATURES: { free: { heading: string; items: readonly LandingFeature[] }; paid: { heading: string; items: readonly LandingFeature[] } } = {
  free: {
    heading: "Free, no account",
    items: [
      { name: "Career Map", href: "/map", body: "4 job titles US employers post for your work, with the résumé lines behind each, dated posting counts and job searches." },
      { name: "Job-title catalog (/roles)", href: "/roles", body: "{families} job families with the titles they are posted under and about how many US postings used each in the last 30 days." },
      { name: "Careers after… pages", href: "/careers-after", body: "the posted jobs that list your old job (teacher, paralegal, cashier and more) as a background in our catalog." },
      {
        name: "Job title translator, job search builder and résumé updater (/tools)",
        href: "/tools",
        body: "turn an old title into the ones posted now, build exact-title searches, and rewrite résumé lines in the words postings use.",
      },
      { name: "Job-title connector (/mcp)", href: "/mcp", body: "a free connector you add to your AI assistant yourself, answered from the same catalog." },
    ],
  },
  paid: {
    heading: "In the 90-Day Career Switch ($99 once)",
    items: [
      { name: "Guided modules with an AI tutor", body: "short lessons for your new title, in the order your map needs them, with a tutor that knows your background and what you built." },
      { name: "Live proof tool", body: "a working tool on your site that a hiring manager can try with their own data." },
      { name: "Your site", body: "yourname.myaiskilltutor.app, with style choices and generated cover pictures." },
      { name: "Verified skill badges", body: "checkable proof of each module you finish, ready for LinkedIn." },
      { name: "Voice model", body: "a model tuned in context on your writing that visitors can compare with the base model." },
      {
        name: "Model Lab",
        body: "train a small open model on your own writing (a real LoRA fine-tune), test it against the base, and keep the results to walk through in an interview; it stays in your account.",
      },
      { name: "Build log", body: "short weekly posts your tutor drafts from your notes and you publish." },
      { name: "News for your field", body: "AI news filtered to the work you do." },
    ],
  },
};

export const LANDING_REMAPPED = {
  kicker: "Weekly career routes",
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
      "Your own site at yourname.myaiskilltutor.app, with a live proof tool hiring managers can try",
      "Verified skill badges anyone can check, ready for LinkedIn",
      "Guided modules with an AI tutor that knows your Career Map",
      "A voice model visitors can try, and Model Lab to train a small model on your own writing",
      "A weekly build log your tutor helps you draft",
      "After 90 days, your earned badges stay verifiable and your site stays live, read-only",
    ],
    cta: `Get the ${PAID_OFFER_NAME} — $99`,
    ctaSignedIn: "Open Proof Studio",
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
    answer: "It can be. Your voice model works in context: we build a voice profile from your samples and run a base model with your examples, and its model card says so. Model Lab, the hands-on AI tuning studio in the paid plan, goes further: it trains a LoRA adapter on an open model from your samples, so the weights change, then tests it against the untuned base.",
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
  body: `Paste your résumé and see where your experience goes next. ${CAREER_MAP_TYPICAL_TIME_SENTENCE.slice(0, -1)}, and it costs nothing.`,
  cta: "Remap my résumé — free",
} as const;
