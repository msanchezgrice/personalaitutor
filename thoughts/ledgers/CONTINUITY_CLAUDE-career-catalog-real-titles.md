# Continuity ledger — career catalog on real posted titles

## Goal
Every title the product shows is a string employers post, backed by a dated posting count. Done means: catalog of role families live in matching, cards, role pages, free tools (résumé updater, title translator, job search), public MCP, relevant news and posts; old maps still render; deployed and live-verified.

## Constraints
- Worktree `/Users/miguel/Developer/aitutor-career-catalog-20261210`, branch `feat/career-catalog-real-titles` (cut from origin/main afd6870). Commit only via the `/commit` skill.
- Contract for all work: `docs/planning/2026-12-10-career-catalog-research/build-spec.md`. Code map: `engine-analysis.md`. Seed: `catalog-seed.json` (regenerate from the scratchpad `catalog/seed.py`; if the scratchpad is gone, the JSON is the source).
- Baseline: `pnpm typecheck` clean; `pnpm test` has exactly 2 known failures in `tests/unit/talent-detail-page.test.ts`.
- No `.env` files in the worktree; verify with unit tests, `next build`, and a Vercel preview.
- Honesty rules in the spec: counts always with date and what they count; résumé rewrites change wording only; no invented statistics.

## Key decisions
- Owner (2026-12-10): real titles only; not every job is renamed (Product Manager stays Product Manager; AI-prefixed titles held back unless résumé shows base job + AI work); catalog is broader than AI jobs; counts from treg/Hirebase with a product token; add a résumé updater; ship public tools, SEO pages and an MCP.
- Thresholds: headline ≥ 25 postings (25–99 = thin), posted-as strings ≥ 10. Old ids never deleted; they resolve to a family with `retired` + `legacyTitle`.
- Counts are read synchronously from a bundled snapshot; the daily cron writes newer rows to Supabase and `ensureLiveTitleCounts()` overlays them (`applyTitleCountOverlay`).
- treg agent `mast-career-counts` (org brain, cap 1500/day, pinned product=aitutor). `TREG_TOKEN` set in Vercel production + preview (sensitive) and in the main checkout's git-ignored `.env`.
- Offer name on the result page standardised to "90-Day Career Switch" (older "90-Day Access" wording remains on /pricing, billing gate, two other pages).

## State
- Done:
  - [x] Research, engine analysis, build spec
  - [x] Grok research round 2 (sources/grok-2: lingo_a/b/c, growth_roles, x_pulse, tool_ideas, role_facts)
  - [x] QA fixes 1, 3–10 (mobile route diagram verified by screenshot at 360/390/430)
  - [x] Catalog core: 107 families, 714 counted titles, scorer, title finder, link builder, overlay, `displayHeadline`
  - [x] Wave 1 (Opus agents, verified): family content for all 107 families; posting-count pipeline (treg client, store, cron `/api/scheduler/career-title-counts` 08:30 UTC, scripts, 58 tests); matching engine on the catalog (`describeCareerMapRoles`, same-title + reach gates, `resume-update.ts` guards, no model-written search strings); public pages `/roles`, `/roles/[id]`, `/roles.json`, `/roles.csv`, `/tools`, `/tools/job-title-translator`, `/tools/job-search`, `/careers-after` (builders in `apps/web/lib/career-catalog/pages.ts`)
  - [x] Migration `career_title_counts` applied to Supabase project kaethhhhddsbpaaaavdp (tables empty until the first cron run); `TREG_TOKEN` set in Vercel production + preview
  - [x] Grok round 3 (sources/grok-3: feeds, mcp_listing, serp)
  - [x] Wave 2 (Opus agents, each re-verified by tsc + tests): catalog top-up to 133 families (10 mainstream: software/devops/mechanical/electrical/manufacturing engineer, data engineer, data scientist, systems administrator, RN, LPN); result cards with real titles, counts, search buttons, legacy note; résumé updater inside the map and as `/tools/resume-updater`; `/roles`, `/roles/[id]`, `/roles.json|csv`, `/tools`, `/tools/job-title-translator`, `/tools/job-search`, `/careers-after/[origin]`; MCP server `/api/mcp` + `/mcp`; news keyed by the map's field with 73 verified field feeds and "Matched: …" instead of a relevance %; social post grounding check; `/remapped` slugs re-pointed with 13 permanent redirects; "170M" line replaced by a computed catalog sentence; one offer name ("90-Day Career Switch")
  - [x] Review fixes by the main session after live model tests on a Vercel preview: `new-name`, `lost-number`, `same-wording` guards in `packages/shared/src/resume-update.ts`; held-title family does not use the advanced slot; own title found when it opens a sentence of a long paragraph (`findTitlesInText`); for a held title the model's brief lists tools the text does not name instead of newcomer gaps (`unmentionedExpectedTools`); same-title fit sentence; nine clerk/agent titles added (Accounts Payable Clerk, Accounting Clerk, Billing Clerk, Payroll Clerk, Customer Service Agent, Call Center Representative, Call Center Agent, Office Assistant, Office Administrator); expected tool falls back to the matched task's first tool
  - [x] Preview checks done on preview 9 (2026-12-10): live maps keep real titles, held-title gaps name unmentioned tools, résumé tool rewrites lines on gpt-4.1 (the small model echoed them), MCP round trip, phone width
  - [x] Committed 212f240 (catalog) and cc505f5 (proof site draft fix: model writes tagline and bio only, translations copied from the map, 3 attempts, reason logged; OPENAI_WRITING_MODEL default gpt-4.1 for résumé updater and site draft)
- Now: [→] Fast-forward main, push, `vercel deploy --prod`, live checks, first count run, `cos-log change`
- Follow-up branches (2026-12-10, owner requests after testing):
  - [ ] `perf/dashboard-load` (worktree aitutor-perf-20261210): dashboard load pass by Gemini 4 Neon via `agy`; findings in docs/planning/2026-12-10-dashboard-performance.md
  - [ ] `design/public-pages` (worktree aitutor-design-20261210): public proof page rebuilt, six site styles + accent, four new example profiles with catalog titles. Owner rule: the before → now mapping is the user's private cheat sheet and is never shown to employers; user sites need not use our brand style
  - [ ] Site-wide marketing shell pass (landing spacing, footer wrap) after the profile work
- Remaining:
  - [ ] Manual, owner only: publish the MCP server to the official registry / connector directories (steps in `docs/mcp/PUBLISHING.md`)
  - [x] Frontline families added on branch `fix/readiness-data` (worktree aitutor-design-20261210, not committed): `cashier`, `retail-sales-associate` (retail), `warehouse-associate`, `delivery-driver` (supply-chain); 137 families; counts re-queried through treg 2026-12-10 and written to the seed + snapshot; careers-after origins cashier / retail-sales-associate / warehouse-associate (delivery-driver origin configured, page not built until 3 families list it); tests in `tests/unit/career-catalog-frontline.test.ts`
  - [x] Sales news feeds: Sales & Marketing Management, Entrepreneur (sales), Sales Gravy added (5 total); Search Engine Land (403) replaced by Search Engine Roundtable
  - [ ] Career Map API rate limit (per IP per hour) blocks more than ~6 test maps an hour; plan live checks around it

## Open questions
- UNCONFIRMED: `next build` runs without env files in this worktree.
- UNCONFIRMED: Supabase MCP `apply_migration` is allowed in this session (earlier phases had Miguel apply migrations).
- UNCONFIRMED: sign-up line wording "unlock the paid tools" (an account lets someone buy them; it does not grant them).

## Working set
- Catalog: `packages/shared/src/career-catalog/{types,index}.ts`, `families/<field>.ts`, `counts-snapshot.json`
- Counts: `apps/web/lib/career-catalog/{treg,counts-store,live-counts}.ts`, `apps/web/app/api/scheduler/career-title-counts/route.ts`
- Matching: `packages/shared/src/career-map.ts`, `packages/shared/src/resume-update.ts`, `apps/web/lib/career-map/generate.ts`
- Pages: `apps/web/app/{roles,tools,careers-after}/**`, `apps/web/lib/career-catalog/pages.ts`
- Tests: `pnpm vitest run tests/unit/career-catalog tests/unit/career-map`; full `pnpm test`; `pnpm typecheck`
