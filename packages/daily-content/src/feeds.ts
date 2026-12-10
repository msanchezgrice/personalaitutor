/**
 * Curated list of real, free AI/tech RSS feeds (Lane A of the briefing engine).
 *
 * Ported from MyDailyDownload `newsletter-backend/news_feeds.py` (absorbed into
 * MAST, rebuild Phase 3.1). Every feed here is a real, publicly-published
 * RSS/Atom feed — no API keys required. Each entry carries a human-readable
 * `source` name (used for citation in the briefing) and a coarse `tier` used
 * only for light prioritization when ranking.
 *
 * If a feed URL ever 404s or stops publishing, the engine logs it and skips it
 * (per-feed try/catch in `fetchAllFeeds`) — a dead feed never breaks a run.
 */

export type FeedTier = "primary" | "press" | "research" | "indie";

export type FeedSource = {
  source: string;
  url: string;
  tier: FeedTier;
  /**
   * Catalog fields (packages/shared career-catalog CAREER_FIELDS ids) this
   * feed genuinely covers. Untagged feeds are general AI/tech sources.
   */
  fields?: readonly string[];
};

// tier: "primary" = first-party lab/company blog (highest trust for attribution)
//       "press"   = established tech press
//       "research"= papers / research aggregators
//       "indie"   = high-signal individual / community
export const FEEDS: FeedSource[] = [
  // ── Established tech press (AI-focused where possible) ──
  { source: "TechCrunch AI", url: "https://techcrunch.com/category/artificial-intelligence/feed/", tier: "press" },
  { source: "The Verge AI", url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml", tier: "press" },
  { source: "VentureBeat AI", url: "https://venturebeat.com/category/ai/feed/", tier: "press" },
  { source: "MIT Technology Review", url: "https://www.technologyreview.com/feed/", tier: "press" },
  { source: "Ars Technica", url: "https://feeds.arstechnica.com/arstechnica/index", tier: "press" },
  { source: "Ars Technica AI", url: "https://arstechnica.com/ai/feed/", tier: "press" },
  { source: "Wired", url: "https://www.wired.com/feed/tag/ai/latest/rss", tier: "press" },
  { source: "ZDNet AI", url: "https://www.zdnet.com/topic/artificial-intelligence/rss.xml", tier: "press" },
  { source: "The Register AI/ML", url: "https://www.theregister.com/software/ai_ml/headlines.atom", tier: "press" },
  { source: "TechCrunch", url: "https://techcrunch.com/feed/", tier: "press" },
  { source: "Engadget", url: "https://www.engadget.com/rss.xml", tier: "press" },
  { source: "TechRadar", url: "https://www.techradar.com/rss", tier: "press" },

  // ── First-party AI lab / company blogs (best for primary-source citation) ──
  { source: "OpenAI Blog", url: "https://openai.com/blog/rss.xml", tier: "primary" },
  { source: "OpenAI News", url: "https://openai.com/news/rss.xml", tier: "primary" },
  { source: "Google AI Blog", url: "https://blog.google/technology/ai/rss/", tier: "primary" },
  { source: "Google DeepMind", url: "https://deepmind.google/blog/rss.xml", tier: "primary" },
  { source: "Microsoft AI Blog", url: "https://blogs.microsoft.com/ai/feed/", tier: "primary" },
  { source: "AWS Machine Learning", url: "https://aws.amazon.com/blogs/machine-learning/feed/", tier: "primary" },
  { source: "NVIDIA Blog", url: "https://blogs.nvidia.com/feed/", tier: "primary" },
  { source: "Meta AI", url: "https://ai.meta.com/blog/rss/", tier: "primary" },
  { source: "Hugging Face Blog", url: "https://huggingface.co/blog/feed.xml", tier: "primary" },
  { source: "Stability AI", url: "https://stability.ai/news?format=rss", tier: "primary" },

  // ── Research / papers ──
  { source: "arXiv cs.AI", url: "https://rss.arxiv.org/rss/cs.AI", tier: "research" },
  { source: "arXiv cs.CL", url: "https://rss.arxiv.org/rss/cs.CL", tier: "research" },
  { source: "arXiv cs.LG", url: "https://rss.arxiv.org/rss/cs.LG", tier: "research" },
  { source: "BAIR Blog", url: "https://bair.berkeley.edu/blog/feed.xml", tier: "research" },

  // ── High-signal indie / community ──
  { source: "Simon Willison", url: "https://simonwillison.net/atom/everything/", tier: "indie", fields: ["engineering"] },
  { source: "Import AI", url: "https://importai.substack.com/feed", tier: "indie" },
  { source: "The Batch (DeepLearning.AI)", url: "https://www.deeplearning.ai/the-batch/feed/", tier: "indie" },
  { source: "Ben's Bites", url: "https://www.bensbites.com/feed", tier: "indie" },
  { source: "Latent Space", url: "https://www.latent.space/feed", tier: "indie" },
  { source: "One Useful Thing (Ethan Mollick)", url: "https://www.oneusefulthing.org/feed", tier: "indie" },
  { source: "Hacker News (front page)", url: "https://hnrss.org/frontpage", tier: "indie", fields: ["engineering"] },

  // ── Marketing / Product / Founder vertical signal ──
  { source: "Marketing AI Institute", url: "https://www.marketingaiinstitute.com/blog/rss.xml", tier: "indie", fields: ["marketing"] },
  { source: "Lenny's Newsletter", url: "https://www.lennysnewsletter.com/feed", tier: "indie", fields: ["product"] },
  // Search Engine Land (searchengineland.com/feed) answered 403 to this fetcher on 2026-12-10; replaced by its sister desk.
  { source: "Search Engine Roundtable", url: "https://www.seroundtable.com/index.rdf", tier: "press", fields: ["marketing"] },
  { source: "Social Media Today", url: "https://www.socialmediatoday.com/feeds/news/", tier: "press", fields: ["marketing"] },
  { source: "Product Hunt", url: "https://www.producthunt.com/feed", tier: "indie" },
];

/**
 * Field feeds (build spec §7, 2026-12-10). Each URL was fetched on
 * 2026-12-10 and returned RSS/Atom XML whose newest item was dated within the
 * previous 30 days. Trade press, professional associations, regulators and
 * research groups; the one vendor blog is marked below. Tiers reuse the four
 * existing ones: regulators publishing their own actions are "primary",
 * trade press and association journals "press", research groups "research",
 * community or vendor sources "indie".
 */
export const FIELD_FEEDS: FeedSource[] = [
  // ── ai ──
  { source: "MIT Technology Review AI", url: "https://www.technologyreview.com/topic/artificial-intelligence/feed", tier: "press", fields: ["ai"] },
  { source: "MIT News AI", url: "https://news.mit.edu/rss/topic/artificial-intelligence2", tier: "research", fields: ["ai"] },
  { source: "IEEE Spectrum AI", url: "https://spectrum.ieee.org/feeds/topic/artificial-intelligence.rss", tier: "press", fields: ["ai", "engineering"] },
  { source: "NIST News", url: "https://www.nist.gov/news-events/news/rss.xml", tier: "primary", fields: ["ai"] },

  // ── engineering ──
  { source: "InfoQ", url: "https://feed.infoq.com/news/", tier: "press", fields: ["engineering"] },
  { source: "The New Stack", url: "https://thenewstack.io/feed/", tier: "press", fields: ["engineering"] },
  { source: "Stack Overflow Blog", url: "https://stackoverflow.blog/feed/", tier: "press", fields: ["engineering"] },
  { source: "The Decoder", url: "https://the-decoder.com/feed/", tier: "press", fields: ["engineering", "ai"] },

  // ── product ──
  { source: "TLDR Product", url: "https://tldr.tech/api/rss/product", tier: "indie", fields: ["product"] },
  { source: "Product Talk", url: "https://www.producttalk.org/feed/", tier: "indie", fields: ["product"] },

  // ── marketing ──
  { source: "Marketing Dive", url: "https://www.marketingdive.com/feeds/news/", tier: "press", fields: ["marketing"] },
  { source: "Digiday", url: "https://digiday.com/feed/", tier: "press", fields: ["marketing"] },
  { source: "AdExchanger", url: "https://www.adexchanger.com/feed/", tier: "press", fields: ["marketing"] },
  { source: "MarTech", url: "https://martech.org/feed/", tier: "press", fields: ["marketing"] },
  { source: "Search Engine Journal", url: "https://www.searchenginejournal.com/feed/", tier: "press", fields: ["marketing"] },

  // ── sales ── (re-checked 2026-12-10 with the engine's user agent and parser)
  { source: "Sales & Marketing Management", url: "https://salesandmarketing.com/feed/", tier: "press", fields: ["sales"] },
  { source: "Entrepreneur (sales)", url: "https://www.entrepreneur.com/topic/sales.rss", tier: "press", fields: ["sales"] },
  { source: "SaaStr", url: "https://www.saastr.com/feed/", tier: "indie", fields: ["sales"] },
  // Sales training firm's blog (Sales Gravy); lowest tier.
  { source: "Sales Gravy", url: "https://salesgravy.com/feed/", tier: "indie", fields: ["sales"] },
  // Vendor blog (HubSpot); lowest tier.
  { source: "HubSpot Sales Blog", url: "https://blog.hubspot.com/sales/rss.xml", tier: "indie", fields: ["sales"] },

  // ── customer ──
  { source: "CX Dive", url: "https://www.customerexperiencedive.com/feeds/news/", tier: "press", fields: ["customer"] },
  { source: "CMSWire", url: "https://feeds.feedburner.com/CMSWire", tier: "press", fields: ["customer", "marketing"] },
  { source: "CustomerThink", url: "https://customerthink.com/feed/", tier: "indie", fields: ["customer"] },
  { source: "CX Today", url: "https://cxtoday.com/feed.xml", tier: "press", fields: ["customer"] },

  // ── operations ──
  { source: "Facilities Dive", url: "https://www.facilitiesdive.com/feeds/news/", tier: "press", fields: ["operations"] },
  { source: "MIT Sloan Management Review", url: "https://sloanreview.mit.edu/feed/", tier: "research", fields: ["operations"] },
  { source: "Work Design Magazine", url: "https://www.workdesign.com/feed/", tier: "press", fields: ["operations"] },

  // ── supply-chain ──
  { source: "Supply Chain Dive", url: "https://www.supplychaindive.com/feeds/news/", tier: "press", fields: ["supply-chain"] },
  { source: "FreightWaves", url: "https://www.freightwaves.com/feed", tier: "press", fields: ["supply-chain"] },
  { source: "Trucking Dive", url: "https://www.truckingdive.com/feeds/news/", tier: "press", fields: ["supply-chain"] },
  { source: "DC Velocity", url: "https://www.dcvelocity.com/feeds/feed.rss", tier: "press", fields: ["supply-chain"] },

  // ── finance ──
  { source: "CFO Dive", url: "https://www.cfodive.com/feeds/news/", tier: "press", fields: ["finance"] },
  { source: "Journal of Accountancy", url: "https://www.journalofaccountancy.com/feed/", tier: "press", fields: ["finance"] },
  { source: "CPA Practice Advisor", url: "https://www.cpapracticeadvisor.com/feed/", tier: "press", fields: ["finance"] },

  // ── hr ──
  { source: "HR Dive", url: "https://www.hrdive.com/feeds/news/", tier: "press", fields: ["hr"] },
  { source: "HRMorning", url: "https://www.hrmorning.com/feed/", tier: "press", fields: ["hr"] },
  { source: "HR Brew", url: "https://www.hr-brew.com/feed", tier: "press", fields: ["hr"] },

  // ── legal ──
  { source: "Insurance Journal", url: "https://www.insurancejournal.com/rss/news/", tier: "press", fields: ["legal"] },
  { source: "FTC press releases", url: "https://www.ftc.gov/feeds/press-release.xml", tier: "primary", fields: ["legal"] },
  { source: "SEC press releases", url: "https://www.sec.gov/news/pressreleases.rss", tier: "primary", fields: ["legal", "finance"] },
  { source: "Above the Law", url: "https://abovethelaw.com/feed/", tier: "press", fields: ["legal"] },
  { source: "ABA Journal", url: "https://www.abajournal.com/news/rss", tier: "press", fields: ["legal"] },

  // ── healthcare ──
  { source: "Healthcare Dive", url: "https://www.healthcaredive.com/feeds/news/", tier: "press", fields: ["healthcare"] },
  { source: "BioPharma Dive", url: "https://www.biopharmadive.com/feeds/news/", tier: "press", fields: ["healthcare"] },
  { source: "Fierce Healthcare", url: "https://www.fiercehealthcare.com/rss/xml", tier: "press", fields: ["healthcare"] },
  { source: "MedPage Today", url: "https://www.medpagetoday.com/rss/headlines.xml", tier: "press", fields: ["healthcare"] },

  // ── education ──
  { source: "Higher Ed Dive", url: "https://www.highereddive.com/feeds/news/", tier: "press", fields: ["education"] },
  { source: "EdSurge", url: "https://www.edsurge.com/articles_rss", tier: "press", fields: ["education"] },
  { source: "K-12 Dive", url: "https://www.k12dive.com/feeds/news/", tier: "press", fields: ["education"] },
  { source: "Inside Higher Ed", url: "https://www.insidehighered.com/rss.xml", tier: "press", fields: ["education"] },

  // ── public-sector ──
  { source: "Government Executive", url: "https://www.govexec.com/rss/all/", tier: "press", fields: ["public-sector"] },
  { source: "Nonprofit Quarterly", url: "https://nonprofitquarterly.org/feed/", tier: "press", fields: ["public-sector"] },
  { source: "Smart Cities Dive", url: "https://www.smartcitiesdive.com/feeds/news/", tier: "press", fields: ["public-sector"] },
  { source: "FedScoop", url: "https://fedscoop.com/feed/", tier: "press", fields: ["public-sector"] },
  { source: "Nextgov/FCW", url: "https://www.nextgov.com/rss/all/", tier: "press", fields: ["public-sector", "it-data"] },

  // ── it-data ──
  { source: "Cybersecurity Dive", url: "https://www.cybersecuritydive.com/feeds/news/", tier: "press", fields: ["it-data"] },
  { source: "CIO Dive", url: "https://www.ciodive.com/feeds/news/", tier: "press", fields: ["it-data"] },
  { source: "CISA advisories", url: "https://www.cisa.gov/cybersecurity-advisories/all.xml", tier: "primary", fields: ["it-data"] },
  { source: "Krebs on Security", url: "https://krebsonsecurity.com/feed/", tier: "indie", fields: ["it-data"] },
  { source: "Dark Reading", url: "https://www.darkreading.com/rss.xml", tier: "press", fields: ["it-data"] },

  // ── creative ──
  { source: "Nielsen Norman Group", url: "https://www.nngroup.com/feed/rss/", tier: "research", fields: ["creative"] },
  { source: "Smashing Magazine", url: "https://www.smashingmagazine.com/feed/", tier: "press", fields: ["creative"] },
  { source: "Creative Bloq", url: "https://www.creativebloq.com/feeds/all", tier: "press", fields: ["creative"] },
  { source: "UX Collective", url: "https://uxdesign.cc/feed", tier: "indie", fields: ["creative"] },

  // ── trades ──
  { source: "Manufacturing Dive", url: "https://www.manufacturingdive.com/feeds/news/", tier: "press", fields: ["trades"] },
  { source: "Construction Dive", url: "https://www.constructiondive.com/feeds/news/", tier: "press", fields: ["trades"] },
  { source: "Utility Dive", url: "https://www.utilitydive.com/feeds/news/", tier: "press", fields: ["trades"] },
  { source: "Solar Power World", url: "https://www.solarpowerworldonline.com/feed/", tier: "press", fields: ["trades"] },
  { source: "Data Center Dynamics", url: "https://www.datacenterdynamics.com/en/rss/", tier: "press", fields: ["trades"] },
  { source: "ACHR News", url: "https://www.achrnews.com/rss/16", tier: "press", fields: ["trades"] },

  // ── retail ──
  { source: "Retail Dive", url: "https://www.retaildive.com/feeds/news/", tier: "press", fields: ["retail"] },
  { source: "Grocery Dive", url: "https://www.grocerydive.com/feeds/news/", tier: "press", fields: ["retail"] },
  { source: "Hotel Dive", url: "https://www.hoteldive.com/feeds/news/", tier: "press", fields: ["retail"] },
  { source: "Skift", url: "https://skift.com/feed/", tier: "press", fields: ["retail"] },
  { source: "Modern Retail", url: "https://www.modernretail.co/feed/", tier: "press", fields: ["retail"] },
  { source: "Restaurant Dive", url: "https://www.restaurantdive.com/feeds/news/", tier: "press", fields: ["retail"] },
];

/** Every feed: the general roster plus the field feeds (the daily cron fetches these once). */
export function allFeeds(): FeedSource[] {
  return [...FEEDS, ...FIELD_FEEDS];
}

/** Every feed tagged with a field, from both lists. */
export function feedsTaggedForField(fieldId: string): FeedSource[] {
  return allFeeds().filter((feed) => feed.fields?.includes(fieldId));
}

/**
 * The feeds an on-demand briefing for one field fetches: the general roster
 * plus that field's own feeds (not all 18 fields' feeds).
 */
export function feedsForField(fieldId: string | null | undefined): FeedSource[] {
  if (!fieldId) return [...FEEDS];
  return [...FEEDS, ...FIELD_FEEDS.filter((feed) => feed.fields?.includes(fieldId))];
}
