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
  - [x] Shipped to production in three pushes on 2026-12-10: catalog + tools + MCP (c92739d, with layout pass, rebuilt public profiles, four gallery examples), then the readiness release (main = 92a3cec)
  - [x] Readiness release (branch `release/readiness`, 2,855 tests, 0 failures; reviewed by Grok via `cursor-agent` and Ember via `muse exec`, two rounds each on the dashboard work, one on the AI client):
    - Dashboard speed: 11 read indexes (live), batched reads, client navigation with prefetch; after any save the next dashboard navigation is a full page load (no `router.refresh()`, it wiped content the legacy runtime had filled in); handlers bound once per node; tutor session cache cleared on end/start; worker memory refresh only on change, at most every 6 h, at least every 24 h; worker no longer writes placeholder news
    - Résumé tool is now a lookup (`/tools/resume-updater`, "What your old résumé lines are called now"): no reworded line anywhere, including Career Map results (`updatedBullet` retired; stored maps drop it on read via `withoutRewordedLines`)
    - Header: How it works, Job titles, Free tools, Examples, Pricing, Guides; "Weekly career routes" for `/remapped`; landing film removed (cannot be re-rendered from the repo: map scenes exist only in the MP4)
    - `/remapped`: five retired slugs redirect to live routes; index shows posting counts
    - Catalog: 137 families (Cashier, Sales Associate, Warehouse Associate, Delivery Driver); sales has 5 feeds
    - AI client (`packages/shared/src/openai-responses.ts`): tiers (`OPENAI_WRITING_MODEL`, `OPENAI_MODEL`, new `OPENAI_FAST_MODEL`), per-attempt timeout, one retry, optional `OPENAI_FALLBACK_MODEL`, per-request deadline (`aiDeadlineFor`), `[ai]` log line with token counts; default model ids unchanged (gpt-4.1 / gpt-4.1-mini)
    - Model ids no longer shown to users (`apps/web/lib/model-display.ts`); profile tools line de-duplicated (`apps/web/lib/proof/tool-names.ts`); employer talent page imports React (the 2 long-failing tests pass)
  - [x] Database cleanup 2026-12-10: `agent_jobs` 962,732 → 3,175, `agent_job_events` ~2.1M → 6,247, `daily_update_emails` 405,276 → 288, QA career maps deleted, tables vacuumed
- Now: [→] Owner-only follow-ups below (main = f99e9b0, 2,874 tests)
- Owner-only (as of 2026-12-10 20:30 UTC):
  - [x] Render worker redeployed 2026-12-10 20:34 UTC from main 419e510 (dashboard: Manual Deploy > Deploy latest commit; auto-deploy is OFF and the branch is main). The worker had been running `codex/tutor-attestation-20261028p` (567091a: shutdown drain in `worker-loops.ts`, `.node-version` 24.22.1, `resend-email.ts`, an expired one-time mail check); that branch is now merged into main so nothing was lost. Verified after deploy: no per-minute daily-update rows, memory.refresh jobs or placeholder news since 20:36 UTC. Second cleanup: 3,081 finished memory jobs (events cascade), 94 per-minute daily rows, the 3 shared placeholder news rows. Tables now: agent_jobs 186, agent_job_events 269, daily_update_emails 286
  - [x] Signed-in checks done 2026-12-10 in the built-in browser (owner signed in): every dashboard tab changes page without a reload and fills in, no script errors; Proof Studio, six styles + accent with live preview, "Draft it from my map" (20 s, tagline + bio + 4 private cheat-sheet rows, nothing published). Server-side dashboard state: median 184 ms (was 793 ms for the summary alone)
  - [x] Found and fixed in that check: (1) on phones the menu button died after the first in-app page change, because the listener sat on a button React replaces; now one document-level listener (`wireMobileDashboardNavOnce` in gemini-runtime.js, test `dashboard-mobile-nav.test.ts`), verified live at 375 px; (2) greeting used the server's UTC clock (`components/dashboard-greeting.tsx`); (3) site builder said "Unsaved design changes" before anything was edited
  - [x] Incident: a QA Career Map (fictional "Dana Whitfield, Accounts Payable Supervisor") drawn signed-out in the built-in browser was claimed by the owner's account when they signed in there at 20:30 UTC (map cookie), and the public page read "Accounts Payable Specialist" for about 10 minutes. Row deleted; page reads "AI Product Manager" again. Rule: never draw test maps in a browser the owner will later sign in to; use the API with `visitor_id = 'qa-catalog-check'`
  - [x] MCP registry: `com.myaiskilltutor/job-titles` 1.0.0 published 2026-12-10 20:29 UTC (status active). Apex TXT proof record rec_c71678f5af572e1f38a299a3; signing key at `~/.mcp-registry/myaiskilltutor/key.pem` (outside the repo). To change the listing, bump `version` in `docs/mcp/server.json` and publish again. Still owner-only: Claude connector directory and ChatGPT submissions (`docs/mcp/PUBLISHING.md` sections 2 and 3)
  - [ ] Owner: retake the Career Map on the new catalog (the stored one predates it, so cheat-sheet rows are loose)
  - [ ] Decide on newer default models (docs/planning/2026-12-10-model-inventory-and-upgrade.md); the plumbing is in, switching is an env change
  - [ ] Scheduled check of the first count-cron run: task `mast-title-count-first-run-check`, 2026-12-11 08:00 CT
- Follow-up branches (2026-12-10, owner requests after testing):
  - [x] `perf/dashboard-load` (worktree aitutor-perf-20261210): dashboard load pass by Gemini 4 Neon via `agy`; findings in docs/planning/2026-12-10-dashboard-performance.md; shipped in the readiness release
  - [x] `design/public-pages` (worktree aitutor-design-20261210): public proof page rebuilt, six site styles + accent, four new example profiles with catalog titles. Owner rule: the before → now mapping is the user's private cheat sheet and is never shown to employers; user sites need not use our brand style
  - [x] Site-wide marketing shell pass (landing spacing, footer wrap) after the profile work
- Remaining:
  - [x] Frontline families added on branch `fix/readiness-data` (shipped): `cashier`, `retail-sales-associate` (retail), `warehouse-associate`, `delivery-driver` (supply-chain); 137 families; counts re-queried through treg 2026-12-10 and written to the seed + snapshot; careers-after origins cashier / retail-sales-associate / warehouse-associate (delivery-driver origin configured, page not built until 3 families list it); tests in `tests/unit/career-catalog-frontline.test.ts`
  - [x] Sales news feeds: Sales & Marketing Management, Entrepreneur (sales), Sales Gravy added (5 total); Search Engine Land (403) replaced by Search Engine Roundtable
  - [ ] Career Map API rate limit (per IP per hour) blocks more than ~6 test maps an hour; plan live checks around it
  - [x] 2026-12-10 model switch LIVE (main f386829): Vercel production has `OPENAI_MODEL=gpt-6.1-terra`, `OPENAI_WRITING_MODEL=gpt-6.2-sol`, `OPENAI_FAST_MODEL=gpt-6-luna`, `OPENAI_FALLBACK_MODEL=gpt-4.1-mini`. Writing tier now covers Career Map, résumé lookup, proof site copy, sandbox app, artifact content, build log draft, social ideas. All three GPT-6 models refuse `temperature`; the client remembers that per process (first call per instance shows attempts 2). Live check: Career Map 20 s on sol, résumé lookup 2 to 3 s. Roll back = remove the four settings and redeploy.
  - [x] Render worker has NO `OPENAI_API_KEY` (keys there: Supabase, Resend, NODE_VERSION, signup report). It makes no AI calls, so model settings there do nothing; an artifact job the worker claims would fail with OPENAI_CONFIG_MISSING (none has; the web app generates them inline).
  - [ ] Directory listings: kit in `docs/mcp/LISTING.md` + `docs/mcp/job-titles-chatgpt-plugin.zip`. Owner must sign in at claude.ai/directory/manage and platform.openai.com/plugins (identity verification, domain token, demo recording for OpenAI).
  - [ ] Output quality (owner, 2026-12-10: projects should produce good outputs; image generation, River tuning, site generation, maybe video). Audit found: no image/audio/video generation anywhere; résumé/brief PDF is one page of Helvetica with lines cut at 110 chars (`apps/web/app/generated/[...slug]/route.ts`); profile and project share images are SVG (no social preview); proof site has no images; artifacts show as raw URLs; Model Lab tune cannot be tried by visitors.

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
- Known limits left in place: memory refresh only considers the 60 most recently updated profiles (179 exist; a learner who only chats can age out); the daily-update cron sweep has no overall deadline; dashboard pages that build a briefing on demand pass no AI deadline (`app/dashboard/_lib.ts`)
