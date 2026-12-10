# AGENTS.md

## What this product is

My AI Skill Tutor (https://www.myaiskilltutor.com) helps working professionals move into AI-era jobs. The promise: your experience isn't obsolete, it's unmapped.

- **Career map** (free, no account): paste or upload a résumé, or describe your last job, and get one new title from a fixed catalog, two alternates, 3-6 skill translations each backed by a verbatim quote from the input, the gaps to close, and a three-piece proof plan. Every map has a shareable page at `/map/{token}`. A map is a starting hypothesis, not a hiring prediction.
- **Proof Studio** (paid): three public pieces that back up the new title: a **site** (`/u/{handle}`), a **voice model** tuned *in context* on the learner's own writing (voice profile + examples in context, not fine-tuned; visitors compare it with the untuned model), and a **build log** of short public posts.
- **Remapped** (public): a library of career routes (old job -> new title), one new route each week.
- The existing product keeps working: role-based weekly plan and modules, a 24/7 AI tutor, daily AI news filtered to the user's field, and the anonymous AI-readiness assessment.

There is one plan ("Career Builder", $49.99/month or $299/year) with a 7-day free trial; a card is required to start the trial. Subscribers manage or cancel it under "Manage billing" in the dashboard header.

## Repository layout

- `apps/web` — Next.js app served at myaiskilltutor.com (App Router). Static assets served from `apps/web/public`. The home page (`app/page.tsx`), `/map`, `/remapped` and the Proof Studio surfaces are React server components on the `rm-` design system; older marketing and dashboard pages are still rendered from HTML templates in `mockups/high_fidelity/` via `apps/web/components/gemini-static-page.tsx`.
- `apps/worker` — background worker (see `docs/render_worker_setup.md`).
- `packages/shared`, `packages/daily-content` — shared libraries.
- `supabase/migrations` — database migrations.
- `tests/` — unit, integration, e2e, and live Playwright/Vitest suites.
- `docs/` — deploy playbooks, env variable instructions, checklists.

## Key routes (production)

- `/` — landing page (features, pricing, FAQ; FAQPage/Organization/WebSite JSON-LD emitted).
- `/map` — free career map input (paste, upload or describe); `/map/{token}` — a map result (noindex, shareable by link).
- `/remapped`, `/remapped/{slug}` — public library of career routes.
- `/assessment/` — anonymous AI skills assessment (no account required to start).
- `/learn`, `/learn/{slug}` — public AI upskilling guides.
- `/employers`, `/employers/talent` — employer info and public talent directory.
- `/u/{handle}`, `/u/{handle}/projects/{slug}`, `/u/{handle}/log/{slug}` — public proof pages (site, voice model, build log posts).
- `https://{handle}.myaiskilltutor.app` (`LEARNER_SITES_DOMAIN`) — the same public proof pages at the learner's own address: `/` is `/u/{handle}`, `/projects/{slug}` and `/log/{slug}` the sub-pages. `proxy.ts` rewrites these before Clerk; every other path on a learner subdomain (dashboard, sign-in, other `/api`, `/map`) redirects to the main site. Rules and tests: `lib/learner-sites.ts`, `tests/unit/learner-sites.test.ts`. Public pages use the subdomain as canonical once published.
- `/gallery` — "Sites learners built": published, non-test learners whose proof site is live (`lib/gallery.ts`), linked at their subdomain; the fictional example is shown apart and labelled.
- `/sign-in`, `/sign-up` — Clerk authentication. `/sign-up?from=map` explains what happens to a saved map.
- `/dashboard/*`, `/onboarding/*` — authenticated and billing-gated; disallowed in robots.txt. Includes `/dashboard/map` (the learner's career map) and `/dashboard/proof` (Proof Studio hub) with `/dashboard/proof/site`, `/dashboard/proof/model` and `/dashboard/proof/log`.
- `/api/career-map/*` — anonymous career map API (rate limited per hashed IP); `/api/voice-models/public/*` — public voice model runs (rate limited); `/api/mcp` — public read-only MCP server (see below). Every other `/api/*` route needs a signed-in user.
- `/mcp` — human docs for the MCP server.

## How agents should interact

- Read `apps/web/public/llms.txt` (served at /llms.txt) for a content map and `apps/web/public/agents.md` (served at /agents.md) for onboarding steps, safe actions, and prohibited actions.
- Machine-readable manifests live in `apps/web/public/.well-known/agent-card.json` and `apps/web/public/.well-known/ai-agent.json` (guardrails).
- Primary CTAs carry `data-testid` and `data-agent-action` attributes; use them as stable selectors.
- Never automate account creation, trial start, payment entry, or content publishing without explicit per-action user confirmation. Publishing a Proof Studio piece (site, voice model, build log post) is content publishing.

## Conventions for coding agents

- Package manager: pnpm 10 (workspace). Do not commit, push, or mutate git history without explicit approval.
- Typecheck: `pnpm typecheck`. Unit tests: `pnpm test`. E2E: `pnpm test:e2e` (Playwright).
- Shared stylesheet for the static-template pages: `apps/web/public/styles.css`. Global focus visibility uses a `:focus-visible` outline rule defined there.
- Security headers (CSP with `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, HSTS) are set centrally in `apps/web/next.config.ts`.
- The templates in `mockups/high_fidelity/` are served to production users; do not change visible above-the-fold content or pre-purchase funnel surfaces when editing them.
- **Career map + Proof Studio (2026-11-25).** The plan and its honesty rules live in `thoughts/shared/plans/2026-11-25-career-map-proof-studio.md`, the codebase notes in `thoughts/shared/research/2026-11-25-career-map-recon.md`, and the approved designs in `thoughts/shared/design/2026-11-25-remap/`. Contracts are in `packages/shared/src/career-map.ts` and `packages/shared/src/proof-studio.ts`.
- **Honesty rules.** No invented statistics, customers, testimonials or user counts. The example person (Maya Ortiz / Kiteborne Games) is fictional and labelled "Example" wherever she appears. The voice model is described as tuned in context (`VOICE_MODEL_METHOD_LABEL`). LLM failures are hard failures with a clear error and retry, never placeholder content.
- **`rm-` design system.** New public and dashboard surfaces use `apps/web/app/remap.css` (imported once in `app/layout.tsx`). Wrap content in `<div className="rm">` (inside `DashboardShell`, use `<div className="rm" style={{ minHeight: 0, background: "transparent" }}>`), use `rm-` classes plus a small CSS module for layout, and do not mix legacy Tailwind utilities into rm pages. `--rm-green` is for lines and fills only; use `--rm-green-deep` for green text and buttons. Shared pieces: `components/remap/*` (`RemapSiteHeader`, `RouteMap`, `TranslationList`, `RouteStrip`) and `components/dashboard/route-*` (dashboard career map, Proof Studio hub, "Your route" card).
- **Model lab (2026-12-08, branch model-lab-river).** `/dashboard/proof/lab` is real LoRA fine-tuning on River (river.ai), separate from the in-context voice model: five training modules (`lib/model-lab/modules.ts`, progress read from what the learner did), a training run on one voice model's samples, the loss curve, a held-out test and a side-by-side comparison with the base model. River's training client is Python only, so `apps/web/api/model_lab_river.py` (Vercel Python function, deps in `apps/web/requirements.txt`, secret = `CRON_SECRET`) does the River calls and the Node routes under `/api/model-lab/*` do auth (paid plan via `resolveVoiceModelOwner`), caps and storage (tables `model_lab_runs`, `model_lab_compares`, migration `20261208150000_add_model_lab.sql`). The lab is off until `RIVER_API_KEY` is set. Caps: `MODEL_LAB_RUNS_PER_MONTH` (3), `MODEL_LAB_GLOBAL_RUNS_PER_MONTH` (30), `MODEL_LAB_COMPARES_PER_DAY` (25), `MODEL_LAB_MAX_TRAIN_TOKENS` (400k per run), one active run per learner. Reaching 80% of the global cap, and turning a learner away at it, alerts the owner (`lib/model-lab/cap-alert.ts`: `[model-lab-cap]` error in Vercel logs, PostHog event `model_lab_global_cap`, email to the first `ADMIN_EMAIL_ALLOWLIST` address via Resend). Cost is shown only when `MODEL_LAB_TRAIN_USD_PER_MTOK` is set, and labelled an estimate. The `river://` checkpoint path never goes to the browser.
- **Tutor chat (2026-12-09).** The Chat Tutor tab (`app/dashboard/chat/page.tsx`, hydrated by `hydrateChatPage` in `public/gemini-runtime.js`) streams from `POST /api/tutor/chat` (NDJSON events, `lib/tutor-chat/events.ts`) through `streamOpenAiResponses` (same provider and model as `callOpenAiResponses`). Each message carries the last turns and an optional lesson id (`?module=<id>` from a lesson page). The server adds a compact learner context built only from the signed-in learner's own records (`lib/tutor-chat/load-context.ts` gathers, `lib/tutor-chat/learner-context.ts` builds; capped at `LEARNER_CONTEXT_MAX_CHARS`, no ids, emails or Model Lab checkpoint paths) and keeps the existing generic and tutor-session prompts. Starter chips come from `lib/tutor-chat/starter-prompts.ts` (deterministic, no model call). The older `/api/projects/[id]/chat` and `/tutor-session/message` routes stay as the fallback.
- **Seed files.** A file whose first line says `FOUNDATION-SEED` fixes exported signatures for parallel work; its owner replaces the body and deletes the marker. A build must never ship with a surviving marker (`grep -rn FOUNDATION-SEED apps packages`).
- **Funnel events.** Persisted funnel event names are registered in `apps/web/lib/funnel-events.ts` (Set + union) and counted in `apps/web/lib/admin-analytics.ts`. Client code sends them with `captureAnalyticsEvent` from `@/lib/analytics`.
- **Linking anonymous work.** Maps drawn before sign-up are linked to the learner by `linkCareerMapsForLearner` (`apps/web/lib/career-map-linking.ts`: the `mast_cm` cookie; same-email linking is switched off), beside `linkAnonymousAssessmentsToProfile`, on dashboard load and in the onboarding claim/complete routes. Both are failure-isolated: they log and never throw.
- **Anonymous funnel rules (security review, 2026-11-25).** A map link is meant to be shared, so holding the token grants reading the map and nothing else: only the browser with the `mast_cm` cookie for that map can save an email on it, an email is set once, and maps attach to accounts by cookie only (`CAREER_MAP_LINK_BY_EMAIL` is off until there is a confirm-by-email step). Public endpoints that call the model record the attempt first and count after, so limits hold under parallel requests. `POST /api/career-map` accepts same-site JSON only. Map tokens are redacted from analytics (`redactPrivatePath`). QA findings and the production walk script are in `thoughts/shared/qa/2026-11-25-launch/`.
- **Dashboard pages.** Each `/dashboard/*` page renders its own `DashboardShell` (pattern: `app/dashboard/social/page.tsx`) and must be registered in `public/gemini-runtime.js` `hydrateCurrentPath`, or the runtime redirects it to `/dashboard/`.
- **Contact enrichment (2026-12-08).** Emails from a career map saved by email (`app/api/career-map/[token]/email`, first capture only) and from a newly created account (`runtimeGetOrCreateProfile`, new profile with an email) are looked up with EnformionGO. Code: `apps/web/lib/enrichment/`; table `contact_enrichments` + `contact_enrichment_optouts` (migration `20261208120000_add_contact_enrichment.sql`); admin page `/dashboard/admin/enrichment`. Rules:
  - **Admin-only.** Enrichment data (summary, raw response, status) appears only on `/dashboard/admin/*` pages and `/api/admin/*` routes guarded by `requireAdminApi` / `isAdmin`. Never in a non-admin API response, public page, analytics event, ad-platform call or email. Outside admin code, import only the void `triggerCareerMapEnrichment` / `triggerSignupEnrichment` from `@/lib/enrichment/triggers` (`tests/unit/contact-enrichment-exposure.test.ts` enforces this).
  - **Never logged.** Log status and counts only: never the email, the response, credentials, or any part of them.
  - **Opt-out and GPC before lookup.** `Sec-GPC: 1` records `skipped_gpc` and never looks the address up; an opted-out email (salted hash in `contact_enrichment_optouts`) gets no provider call and nothing stored. Adding an opt-out deletes stored data.
  - **One lookup per email, ever** (an `error` may be retried after 24 hours), under a global daily cap (`CONTACT_ENRICHMENT_DAILY_CAP`). Runs after the response via `after()`; never throws to the caller.
  - **Provider endpoints limited to `POST /PersonSearch`** with `galaxy-search-type: Person`. No criminal, property, bankruptcy, business or other Enformion searches. Results must not be used for eligibility decisions (employment, credit, insurance, housing); the privacy policy section `contact-enrichment` says so.
- **Public MCP server (2026-12-10, build spec §8).** `POST /api/mcp` (`app/api/mcp/route.ts`) is a hand-written, stateless Streamable HTTP server (`lib/mcp/protocol.ts`, no SDK dependency) that answers revision 2026-07-28 (`server/discover`, `_meta` + `MCP-Protocol-Version`/`Mcp-Method`/`Mcp-Name` checks) and the `initialize` era (2025-11-25, 2025-06-18, 2025-03-26). Five read-only tools in `lib/mcp/tools.ts` (`list_role_families`, `get_role_family`, `translate_job_title`, `match_background`, `build_job_search_links`) read the role-family catalog through `lib/career-catalog/pages.ts`; `tools/call` awaits `ensureLiveTitleCounts()`, `tools/list` touches nothing. Rate limit is in memory per instance (`lib/mcp/rate-limit.ts`, `MCP_RATE_LIMIT_PER_MINUTE`, default 120). Docs page `/mcp`; registry metadata `docs/mcp/server.json`; owner listing steps `docs/mcp/PUBLISHING.md`. Rules:
  - Read-only, no account, no key. Never add a tool that writes, sends, calls a model or another service; keep every annotation `readOnlyHint: true`, `openWorldHint: false`.
  - Never log or store request bodies or tool arguments (`match_background` takes free text about a person's work).
  - Every result carries the count source line, the check date and the role page URL on https://www.myaiskilltutor.com. Counts follow the catalog honesty rules: dated, described as title-word matches in one index, never "open jobs" or "demand"; posted strings under 10 are not shown.
  - `translate_job_title` never guesses: posted title, then an older title this site used (marked `old-name`), then keyword candidates marked `closest` only above `CLOSEST_MIN_SCORE`, else `none`.
  - Keep the tool list order stable and the definitions free of instructions to call other tools.
