import Link from "next/link";
import { getLearnArticles } from "@/lib/learn-content";
import {
  getLatestLearningArticles,
  getLearningCollectionsWithArticles,
} from "@/lib/learning-taxonomy";
import {
  BRAND_LINKEDIN_URL,
  BRAND_NAME,
  BRAND_X_URL,
} from "@/lib/site";

type LearningFooterProps = {
  currentSlug?: string;
};

export function LearningFooter({ currentSlug }: LearningFooterProps) {
  const articles = getLearnArticles();
  const collections = getLearningCollectionsWithArticles(articles);
  const latestArticles = getLatestLearningArticles(articles, 5).filter((article) => article.slug !== currentSlug).slice(0, 3);

  return (
    <footer className="learning-footer mt-16 overflow-hidden border-t border-slate-200/80">
      <div className="container max-w-6xl py-10 md:py-12">
        <section className="mb-10 rounded-[32px] bg-gradient-to-r from-emerald-50 via-white to-cyan-50 p-6 shadow-[0_24px_60px_rgba(15,23,42,0.08)] sm:p-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/15 text-xl text-emerald-500">
                <i className="fa-solid fa-arrow-trend-up"></i>
              </div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-600">Next Step</div>
              <h2 className="max-w-2xl text-xl font-[Outfit] text-slate-900 sm:text-2xl">
                Read one guide, ship one workflow, publish one proof artifact.
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-600">
                The learning journal should hand off cleanly into the product: read, build, verify, then make the evidence public.
              </p>
            </div>

            <div className="min-w-0 flex flex-col gap-3 sm:flex-row">
              <Link href="/map" className="btn btn-primary justify-center" data-learn-cta="footer-map">
                Map My Career Free
              </Link>
              <Link href="/assessment" className="btn btn-secondary justify-center" data-learn-cta="footer-assessment">
                Free Assessment
              </Link>
            </div>
          </div>
        </section>

        <div className="grid gap-8 border-t border-slate-200 pt-8 md:grid-cols-[minmax(0,1.1fr),minmax(0,0.9fr),minmax(0,1fr)]">
          <section className="min-w-0 space-y-4">
            <Link href="/learn" className="inline-flex items-center gap-3">
              <img src="/assets/branding/logo-mark.svg" alt={BRAND_NAME} className="h-11 w-11 object-contain" />
              <div>
                <div className="font-[Outfit] text-2xl font-semibold text-slate-900">{BRAND_NAME}</div>
                <div className="text-sm text-slate-500">Learning Journal</div>
              </div>
            </Link>
            <p className="max-w-sm text-sm leading-7 text-slate-600">
              <span className="sm:hidden">Practical writing for AI skills, workflow leverage, and public proof.</span>
              <span className="hidden sm:inline">Practical writing for people building AI skills, workflow leverage, portfolio proof, and clearer career stories.</span>
            </p>
            <div className="flex items-center gap-3 text-sm text-slate-600">
              <a href={BRAND_X_URL} target="_blank" rel="noreferrer" className="rounded-full border border-slate-300 bg-white px-4 py-2 hover:border-cyan-400/60 hover:text-slate-900 transition">
                X
              </a>
              <a href={BRAND_LINKEDIN_URL} target="_blank" rel="noreferrer" className="rounded-full border border-slate-300 bg-white px-4 py-2 hover:border-cyan-400/60 hover:text-slate-900 transition">
                LinkedIn
              </a>
            </div>
          </section>

          <section className="min-w-0">
            <div className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Explore</div>
            <div className="space-y-3 text-sm text-slate-600">
              <a href="/learn#latest" className="block hover:text-slate-900 transition">Start Here</a>
              <a href="/learn#all-guides" className="block hover:text-slate-900 transition">All Guides</a>
              {collections.map((collection) => (
                <a key={collection.id} href={collection.href} className="block hover:text-slate-900 transition">
                  {collection.label}
                </a>
              ))}
              <a href="/map" className="block hover:text-slate-900 transition">Career Map (Free)</a>
              <a href="/remapped" className="block hover:text-slate-900 transition">Remapped Roles</a>
              <a href="/assessment" className="block hover:text-slate-900 transition">AI Readiness Assessment</a>
              <a href="/tools/career-remapping" className="block hover:text-slate-900 transition">Free Career Tools</a>
              <a href="/u/maya-ortiz" className="block hover:text-slate-900 transition">Example Proof Profile</a>
              <a href="/gallery" className="block hover:text-slate-900 transition">Sites Learners Built</a>
              <a href="/" className="block hover:text-slate-900 transition">Home</a>
              <a href="/employers" className="block hover:text-slate-900 transition">For Employers</a>
              <a href="/privacy" className="block hover:text-slate-900 transition">Privacy Policy</a>
              <a href="/terms" className="block hover:text-slate-900 transition">Terms of Service</a>
            </div>
          </section>

          <section className="min-w-0">
            <div className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Read Next</div>
            <div className="space-y-3 text-sm text-slate-600">
              {latestArticles.map((article) => (
                <a
                  key={article.slug}
                  href={`/learn/${article.slug}`}
                  className="block hover:text-slate-900 transition"
                >
                  <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    {article.category}
                  </div>
                  <div className="mt-1 text-sm font-medium leading-6 text-slate-900">{article.title}</div>
                </a>
              ))}
            </div>
          </section>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-slate-200 pt-6 text-sm text-slate-500 md:flex-row md:items-center md:justify-between">
          <p>Learning is the editorial layer of {BRAND_NAME}.</p>
          <p>Use the guides to move from AI reading into shipped workflow proof.</p>
          <p className="flex gap-4">
            <a href="/privacy" className="hover:text-slate-900 transition" data-testid="footer-privacy">Privacy</a>
            <a href="/terms" className="hover:text-slate-900 transition" data-testid="footer-terms">Terms</a>
          </p>
        </div>
      </div>
    </footer>
  );
}
