# Engine analysis for the career catalog rebuild — December 10, 2026

Read-only code analysis of branch `feat/career-catalog-real-titles` (cut from main). Nothing in the product was changed. Paths are relative to the repo root; `web/` = `apps/web/`, `shared/` = `packages/shared/src/`. Sections C and D were mapped by two sub-agents and spot-checked (five of their line references re-read and confirmed); everything else was read directly.

---

## A. Translation engine ("skill translations")

### How it is produced, end to end

1. **Input.** `prepareCareerMapInput` normalises the input and caps it at 12,000 characters (`web/lib/career-map/generate.ts:43,57-64`). The same capped text is what grounding checks against.
2. **Candidates.** The keyword scorer pre-selects 10 broad roles (`generate.ts:120`, `shared/career-taxonomy-research.ts:1677`).
   - Each candidate goes into the prompt with its `titleVariants`, the first 3 `typicalGaps`, `searchQueries` and `honestObstacleNote` (`career-taxonomy-research.ts:1786-1802`).
   - `coreCapabilities` and `sourceBackgrounds` are never sent to the model.
   - The 33 core titles go in as `id | title | line | blurb` only (`generate.ts:66-71,161-163`).
3. **Prompt.**
   - JSON shape for a translation: `before` 4-110 chars, `evidence` an exact quote of 3-20 words, `now` a gerund phrase of 3-7 words, `explanation` 12-260 chars (`generate.ts:97-104`).
   - Rules 1-5 cover grounding (`generate.ts:170-175`).
   - Rules 6-9 cover honesty: no invented tools, numbers or years, and direction-not-achievement (`generate.ts:177-181`).
   - Rule 3 is the only anti-promotion rule: "owns / leads / heads / manages" may appear only if the quote says so (`:173`).
4. **Model call.** `callOpenAiResponses` with JSON mode, temperature 0.3, then a single retry at 0.2 that lists the problems from the first attempt (`generate.ts:909-941`). `maxOutputTokens` is 3400 (`:916`).
5. **Validation** (`evaluateCareerMapOutput`, `generate.ts:625-799`). Each translation must:
   - pass `careerMapTranslationSchema` (`shared/career-map.ts:217-226`; storage limits 160 / 240 / 90 / 420)
   - have its evidence **replaced by the exact span cut from the input** (`locateEvidence`, `generate.ts:458-498`, applied at `:700-711`)
   - contain no number that is not in the input (`:712-718`)
   - contain no invented "N years" (`:719-724`)
   - not repeat the evidence or the `now` of another translation (`:725-731`)
   - Pass threshold: at least 3 grounded translations (2 for a one-line input) (`:628,737-742`). At most 6 are kept (`:48,767`).
6. **Prose checks** (`checkClaims`, `generate.ts:806-885`):
   - `findCurrentAiClaim` runs on every explanation and every proof-plan field (`:830-837`), using the patterns at `:344-398`. It is switched off entirely when the input mentions AI (`:381`).
   - `inventedYears` runs on all prose and gaps (`:826-829`).
   - **Not checked:** `before` and `now` against the "already does AI" detector, and `now` against the evidence. `now` is only checked for invented numbers (`:712`).

### Storage

- `career_maps.map` is jsonb (`supabase/migrations/20261126030000_add_career_map_and_proof_studio.sql:19`). `primary_title_id` is a separate text column (`:23`), written at `web/lib/career-map/store.ts:299`.
- The validated object is stored as-is (`store.ts:272-309`).
- **Reads do not re-validate.** `fromRow` casts `row.map as CareerMap` (`store.ts:146`), and `careerMapSchema` is used only inside `generate.ts:781`. So new optional fields cost nothing for old rows.

### Where translations are rendered or used

| Surface | Location | What it shows |
|---|---|---|
| Result page `/map/{token}` | `web/components/career-map/career-map-result.tsx:387-410` | Quote, "Becomes" label (`input-helpers.ts:393`), `now`, explanation |
| Dashboard map | `web/components/dashboard/route-career-map-view.tsx:87-96` via `TranslationList` (`web/components/remap/translation-list.tsx:18-42`) | Same fields |
| Map email | `web/lib/career-map/email.ts` (~`:60` and `:91`) | First 4 as `before -> now` |
| Proof site draft | `web/lib/proof/site-draft.ts:60` (prompt facts) | LLM rewrites them for the public site |
| Proof site editor | `web/components/proof/site-editor.tsx:78` | Prefills before/now |
| Public proof site | `web/components/proof/site-page.tsx:269` | Shows them |
| `/u/{handle}` JSON-LD | `web/app/u/[handle]/page.tsx:399` | `knowsAbout` = `now` |
| Gallery | `web/app/gallery/page.tsx:91-97` | First two `now` chips |
| Tutor and coach context | `web/lib/tutor-chat/learner-context.ts:109`, `web/lib/tutor/coach-context.ts:120` | `now` as "topSkills"; evidence as résumé lines |

The proof site draft has its own grounding check, `findProofSiteDraftGroundingIssue`: digits must exist in the map, and each rewritten row must share at least 50% of its content words with one map row (`site-draft.ts:126-155`). That word-overlap check is the closest existing pattern for a "rewritten bullet" guard.

### Guards against overstating, and the gap

Guards that exist:

- verbatim evidence (code)
- no invented numbers or years (code)
- no "you already use AI" claims, in prose only and only when the input never mentions AI (code)
- "owns / leads" only if the quote says so (prompt only, no code check)

What lets "led an invoice team" become "building automated invoice processing workflows":

- `now` is allowed to be any destination skill. Nothing ties its scope to the quote.
- The UI's "Becomes" label (`input-helpers.ts:393`) reads as a rewrite of the line, while the intro copy (`career-map-result.tsx:391-394`) calls it the direction the work can grow into.
- Older maps and the example hold present-tense `now` values ("Builds AI launch workflows", `shared/career-map.ts:450-453`; the same in every Remapped route, e.g. `web/lib/remapped/routes.ts:28`). Rule 4 forbids exactly that.

### Per-role data that already exists

- **Broad roles (50)** have these fields (`shared/career-taxonomy-research.ts:87-113`): `titleVariants` (3-5 posted strings), `sourceBackgrounds`, `coreCapabilities` (3-6 O*NET-style activities), `typicalGaps` (3-4 concrete two-week skills), `searchQueries`, `blsSocCode`/`blsOccupationTitle`, `recommendedProofTool`, `honestObstacleNote`, `signals`.
- **Core titles (33)** have only `blurb`, `line` and `careerPathId` (`shared/career-map.ts:46-54`).
- **No task-level vocabulary exists anywhere.** Nothing maps an old task phrase to its current posted name or expected tool. `coreCapabilities` is the closest, but it describes the role, not tasks.

### Proposal: smallest "résumé updater"

**Goal.** For each quoted line, show:

- (1) what the task is called in postings now
- (2) a rewritten bullet in current wording that claims nothing new
- (3) the tool or skill now expected for that task

**Schema.** Add three optional fields to `careerMapTranslationSchema` (`shared/career-map.ts:217`):

- `postedAs`: string, 3-60 chars
- `updatedBullet`: string, 8-200 chars
- `expectedTool`: string, 3-60 chars

Making them optional keeps old maps valid for TypeScript and the UI. The DB needs no change, because `map` is jsonb and reads are cast (`store.ts:146`).

**Catalog data.** Each role family gets a short `taskVocabulary` list of `{ task, postedAs, expectedTools[] }`, authored the same way `typicalGaps` was. The prompt receives only the vocabulary of the 4 chosen families, alongside the candidate block (`career-taxonomy-research.ts:1786`). The model must pick `postedAs` and `expectedTool` from that list, or leave them out. This is the same "closed list" approach as `titleId`.

**Validation.** Add to `evaluateCareerMapOutput`, next to `:711-735`:

1. `updatedBullet` passes `inventedNumbers` and `inventedYears`.
2. It shares at least 50% of its content words with `evidence + before`. Reuse `overlapRatio` from `site-draft.ts:115-121` and export it.
3. Leadership or scale verbs (led, managed, owned, headed, built, automated, launched) appear only if the evidence contains them. This puts rule 3 (`generate.ts:173`) into code.
4. No AI word appears unless the evidence has one (`CLAIM_AI_PATTERN`, `generate.ts:347`). This blocks "used AI to…".
5. `postedAs` and `expectedTool` must match the vocabulary list, normalised.

A failing field is **dropped**, not the whole translation, so the map still renders.

**Budget.** Raise `maxOutputTokens` (`generate.ts:916`): three new fields on up to 6 rows will push past 3400.

**Rendering.**

- On the result page, inside each translation `<li>` (`career-map-result.tsx:397-407`), add a second block under the quote:
  - "Posted as: {postedAs}"
  - "Your line, in current wording: {updatedBullet}" with a copy button
  - "Postings expect: {expectedTool}", phrased as expectation, never as something the person used
- On the dashboard, the same three fields via optional props on `TranslationList` (`translation-list.tsx:9-16`); `route-career-map-view.tsx:90-95` passes them through.
- Optionally add an "Updated résumé lines" block to the email (`email.ts:91`).
- Hide the block when the fields are absent, so old maps render unchanged.

**Not covered: lines beyond the 6 translations.** Translations are capped at 6 (`generate.ts:48`), so an updater for every résumé line would need a separate list. Start with the translation rows.

---

## B. Catalog blast radius

### How a stored map resolves titles

- `getCareerMapTitle(id)` does a linear find over `ALL_CAREER_MAP_TITLES` (33 core + 50 broad) and returns `null` for an unknown id (`shared/career-map.ts:100-108`).
- There is no alias map today.
- `resolveCareerMapTitleId` (`generate.ts:246-253`) maps slug and title-text variants to ids, but only during generation.

### Dependents and what happens if an id is retired

| # | Dependent | Location | Behaviour on unknown id today |
|---|---|---|---|
| 1 | Zod `titleId` refine | `shared/career-map.ts:187` | New generations reject it (UNKNOWN_TITLE_ID). Stored maps are never re-parsed. |
| 2 | Result page | `career-map-result.tsx:48-56,202-205` | Unknown **primary** shows the failed state "We couldn't draw this map", so the old map is lost to the viewer. Unknown **alternates** are silently dropped (`:51-54,350-351`) and the role count shrinks. |
| 3 | `/map/[token]` metadata | `web/app/map/[token]/page.tsx:42-44` | Generic title |
| 4 | Map OG image | `web/components/career-map/og-image.tsx:106-107` | Brand card |
| 5 | Dashboard map, "Your route" card | `route-career-map-view.tsx:35-39`, `route-card.tsx:55` | **Raw id shown as the title** (e.g. "model-evaluator"); line falls back to growth (`route-career-map-view.tsx:72`) |
| 6 | Map email | `email.ts:31,55,95` | Raw id in the email |
| 7 | Proof site draft | `web/lib/proof/site-draft.ts:31,50-56,162,189` | Raw id becomes `newTitle` in the LLM facts |
| 8 | Proof Studio hub | `web/app/dashboard/proof/page.tsx:70-71` | Falls back to the career-path label |
| 9 | Site editor | `web/components/proof/site-editor.tsx:74,170` | Empty title |
| 10 | Build log context | `web/lib/build-log/context.ts:26` | `newTitle` null. `getAuthorNewTitle` prefers the proof site's stored **string** (`:39-40`, column `proof_sites.new_title`, migration `…030000…:47`), so published sites keep the old title text. |
| 11 | Tutor and coach context | `web/lib/tutor-chat/learner-context.ts:102-103` | Map context dropped entirely |
| 12 | Coach context | `web/lib/tutor/coach-context.ts:108-109` | Map context dropped entirely |
| 13 | Course "switch track" suggestion | `web/app/dashboard/course/page.tsx:15-21` | Uses `title.careerPathId`; the suggestion disappears |
| 14 | Weekly plan and modules | — | **Not keyed by map titles.** Keyed by `learner_profiles.career_path_id`, set in onboarding (`web/app/api/onboarding/complete/route.ts:43,107`) and switched by `web/app/api/course/track/route.ts:8-13`. A map title's `careerPathId` only feeds #13 and the diversity check (`generate.ts:859-861`). |
| 15 | Remapped routes | `web/lib/remapped/routes.ts:22…990` (16 `toTitleId`s, not 17), `NEARBY_STOPS` `:1056-1073` | `getRemappedDestination` **throws** `REMAPPED_UNKNOWN_TITLE` (`:1110-1113`), so the page errors. Nearby stops are filtered out (`:1117-1122`). |
| 16 | Landing route list | `web/components/landing/landing-data.ts:8-18` | Route skipped |
| 17 | Landing hero map | `web/components/landing/hero-network-map.tsx:28,31,73-148` | **Hard-coded SVG text**, not from the catalog: Model Evaluator, Lifecycle Automation, Agent Ops, AI Trainer, AI Product Manager, Go-to-Market Engineer. Caption at `landing-content.ts:25`. |
| 18 | Example person | `shared/career-map.ts:404-466`, `web/components/proof/example-profile.tsx:66-67`, `landing-content.ts:69-79` | Primary `gtm-engineer`; alternates `lifecycle-automation-lead`, `ai-content-strategist`, `conversation-designer`. Retiring `lifecycle-automation-lead` silently drops an alternate. |
| 19 | Gallery | `web/app/gallery/page.tsx:83-97`, `web/lib/gallery.ts:70` | Uses stored proof site `newTitle` strings and the example. No ids. |
| 20 | Prompt hard-coding | `generate.ts:50` (`GENERIC_OPS_PAIR`), `:139`, `:186` (rule 12 lists about 20 core ids by name), `:187` (example queries "Knowledge Operations Lead"); `career-taxonomy-research.ts:1612` (`GENERIC_COLLAPSE_TITLES`) | Must be rewritten with the catalog |
| 21 | Copy that counts the catalog | `web/app/map/page.tsx:92` ("from {ALL…length} AI-era roles across 12 industries"), `web/components/career-map/input-helpers.ts:123` ("Mapping 33 AI-era titles", core count only) | The two counts already disagree (83 vs 33) |
| 22 | Analytics | `web/app/api/career-map/route.ts:308` (`primary_title_id`), `career-map-actions.tsx:44,67`, `career-map-input.tsx:230` | Old ids stay in PostHog history |
| 23 | Learn articles linking to route slugs | `web/lib/ai-career-guides-content.ts:172` (`/remapped/qa-tester-to-model-evaluator` and 4 more), `:242` (table row "Model Evaluator") | Links break if a route is removed without a redirect |
| 24 | Tests | `tests/unit/remapped-routes.test.ts:70-80` (every `toTitleId` in `CAREER_MAP_TITLE_IDS`, core only) | 13 unit test files hard-code old ids (gtm-engineer, model-evaluator, lifecycle-automation-lead…): chat-route-coaching-stream, proof-site-routes, landing-page-copy, remapped-pages, career-public-routes, career-map-engine-generate, career-map-engine-store, remapped-routes, career-map-ui-result, landing-home-page, chat-career-coaching, career-map-honesty, tutor-chat-context. Shared fixtures are in `tests/unit/career-map-fixtures.ts`. |

### Safe pattern

**Never delete an id.** Keep every old id in the catalog data with:

- `retiredAt`
- `replacedBy: <familyId>`
- its old display title

Then:

- Make `getCareerMapTitle` resolve retired ids to their replacement family for display, or return the retired entry flagged.
- Do **not** add retired ids to the list the prompt and the schema accept for new maps. Split the catalog into "valid for new maps" and "resolvable for old maps".
- That one change fixes #2-#13 and #18 at once.
- Where only the posted name changes, **keep the id and change the display title**.

For Remapped (#15, #23):

- Keep old slugs resolvable through a `retiredSlug -> newSlug` map.
- Add permanent redirects. There are none today: `next.config.ts` and `proxy.ts` have no slug redirects.
- List only live slugs in the sitemap (`web/app/sitemap.ts:23-26,44-46`).

---

## C. Social posts (mapped by sub-agent, spot-checked)

**Social Drafts tab (live).**

- The page is a shell (`web/app/dashboard/social/page.tsx`). The UI is built in the browser by `hydrateSocialPage` (`web/public/gemini-runtime.js:3598-3970`), which posts to `/api/social/drafts/ideas` (`web/app/api/social/drafts/ideas/route.ts:32`). That calls `runtimeGenerateSocialIdeas` (`web/lib/runtime.ts:4206-4358`).
- The model call is a raw OpenAI fetch, `OPENAI_MODEL ?? gpt-4.1-mini`, temperature 0.7 (`:4309-4320`).
- **Prompt inputs** (`:4284-4306`):
  - headline from `resolveLearnerRoleLabel({headline, careerPathId})` (confirmed at `:4296`)
  - goals, tools, skill % scores, a project and the last 2 build-log messages
- **The career map title is not an input.** Neither are modules or news. The share-to-LinkedIn/X links are at `gemini-runtime.js:3811-3816`. The same generator feeds the home "Today's draft" card (`gemini-runtime.js:2460-2492`).

**Build log "Draft from my notes."**

- Generator: `web/lib/build-log/draft.ts:35-88,140-171`.
- Prompt lines: "working toward the role ${newTitle}" and "previous role" (`draft.ts:69,72`). `newTitle` comes from the map via `getBuildLogMapContext` (`web/lib/build-log/context.ts:26`).
- The suggested first post is `map.proofPlan.buildLog.firstPostTitle`, stored as text inside the map jsonb.

**Template drafts.**

- `runtimeCreateSocialDrafts` (`runtime.ts:4360-4428`) has no LLM call. Its fixed text claims "Platform Verified build log plus artifacts" and "building AI-native skills" regardless of what the person has done (`:4391-4393`).
- The sub-agent found no UI caller (UNVERIFIED).
- "api" publish mode always fails (`:4503-4510`).

**OG images.**

- Build-log byline: `web/app/api/og/log/[handle]/[slug]/route.tsx:31,35`.
- Map OG: `og-image.tsx:106-127`.
- Profile OG footer always says "System-Verified Proof of Work" (`shared/store.ts:1927`).

**What the catalog change breaks.**

- Social ideas do not use titles at all, so they stay generic: the voice is driven by one of 9 career-path names.
- `gemini-runtime.js:1803-1813` holds a **hard-coded copy** of those names.
- Build-log and OG bylines keep old title strings through `proof_sites.new_title`.
- Old `firstPostTitle` strings remain inside stored maps.

**Already stale or generic.**

- Social ideas have no grounding rule; skill % scores can leak into public posts (`runtime.ts:4301`).
- The regex rewrites "your/their" into "my" (`runtime.ts:3433-3436`).
- Template drafts make unconditional "verified" claims.
- The mockup example posts are fixed (`mockups/high_fidelity/dashboard/social/index.html:117-137`).

**To make posts catalog-relevant.** Pass the map's family title, its `postedAs` vocabulary and `typicalGaps` into the social-ideas prompt next to `:4296`. Add the build-log grounding rules (`draft.ts:53`).

---

## D. News filter (mapped by sub-agent, spot-checked)

**Sources and cadence.**

- 37 RSS/Atom feeds are hard-coded in `packages/daily-content/src/feeds.ts:26-74`. Only 5 are field-specific (`:69-73`), all marketing/product.
- Cron: `web/vercel.json` runs `/api/scheduler/news-refresh` at `0 10 * * *`.
- The GET handler calls `refreshAllDailyBriefings` (`web/lib/daily-briefing.ts:176-235`), which does one fetch pass for all 9 paths.
- Storage: `daily_briefings`, unique on `(career_path_id, briefing_date)` (`supabase/migrations/20260707210000_add_daily_briefings_actions_streaks.sql:14-22`).
- Per-user copies go to `news_insights`.

**Key.**

- The per-user key is **only** `learner_profiles.careerPathId`, with assessment paths as fallback (`web/lib/runtime.ts:4857-4861`, confirmed).
- `resolveBriefingPathId` defaults to `product-management` (`daily-briefing.ts:31-38`, confirmed).
- Profiles are created with `product-management` (`runtime.ts:604`), so the assessment fallback is effectively never reached.
- Nothing in the news pipeline reads `career_maps`.

**Mapping a field to topics.**

- `packages/daily-content/src/taxonomy.ts:29-181` holds per-path search terms (`buildCategories` `:151-171`, `getCareerPathCategory` `:179-181`).
- Ranking (`packages/daily-content/src/engine.ts:322-359`) is single-word overlap plus a 0.15 floor (`:340`, confirmed), multiplied by recency, how many feeds ran the story, and source type. "ai" is a stopword.
- The LLM (`gpt-4.1-mini`) only rewrites the top 6 (`engine.ts:365-414,544-546`).

**Relevance bugs.**

- Zero-overlap stories still rank because of the floor.
- Terms are split into generic single words.
- HR, support, ops, QA and design have no feeds of their own.
- The displayed "Relevance N%" is 100 − 10·rank (`daily-briefing.ts:317-318`).
- When the briefing fails, the fallback serves 3 hard-coded global stories with copy saying they are "matched to your current goals" (`runtime.ts:4884-4890`).
- The map title's `careerPathId` is never synced to the profile.
- The landing copy "filtered to the job you are moving into" (`web/components/landing/landing-content.ts:138`, confirmed) is therefore not true for map users.

**Re-keying to role families.**

1. Add family categories `{id, name, searchTerms}` to the category map in `taxonomy.ts`. `daily_briefings.career_path_id` is free text, so this needs no migration.
2. Resolve the family from the learner's latest map `primary_title_id` and put it **first** in `runtime.ts:4857`.
3. Loop families in `refreshAllDailyBriefings` (`daily-briefing.ts:184`).

Each family adds up to 6 rewrite calls a day. Fix the floor and the single-word split at the same time, or the families inherit the generic-match problem.

---

## E. Conventions the build must follow

1. **Cron routes.**
   - Export `GET`, start with `const unauthorized = requireCronSecret(req); if (unauthorized) return unauthorized;` (`web/lib/cron-auth.ts:15-29`; pattern at `web/app/api/scheduler/news-refresh/route.ts:17-19`), and set `export const maxDuration = 300` (`:9`).
   - Missing `CRON_SECRET` fails closed with a 401.
   - Register the route in `web/vercel.json` `crons` (`:9-26`).
   - Put it under `/api/scheduler/*`, which is already public to Clerk (`web/proxy.ts:75-77`). A cron anywhere else must be added to `isPublicRoute`.
   - Vercel cron sends GET; POST-only handlers fail.
2. **Migrations and DB access.**
   - Migrations are named `supabase/migrations/YYYYMMDDHHMMSS_snake_description.sql` (latest is `20261209223000_pass_entitlements_and_conversion_idempotency.sql`).
   - Convention from the career-map migration: additive only, RLS on with no policies, grants revoked, service-role access only (`…20261126030000…sql:1-7`).
   - `pnpm verify:migrations` runs `scripts/verify_migrations.sh`, which only checks that the CLI exists, that `.sql` files exist, and that `supabase migration list` runs (`:1-22`). It does not lint SQL.
   - Server-side access: `getSupabaseAdminClient()` (`web/lib/supabase-admin.ts:7`). Stores honour `PERSISTENCE_MODE` (memory in tests, `vitest.config.ts:24`; see `web/lib/career-map/store.ts:21`).
3. **Env vars.**
   - Documented in `docs/env_variables_instructions.md` (a table, e.g. `:16,33,40`) and `.env.example`.
   - Read directly as `process.env.X` at call time (e.g. `cron-auth.ts:16`). There is no central env module.
   - **`CRON_SECRET` is in neither doc**; a grep finds no match. A new catalog-ingestion key (e.g. treg/Hirebase) needs a row in both.
4. **Unit tests.**
   - `pnpm test` = `vitest run tests/unit` (`package.json:8`), with the `@`, `@aitutor/shared` and `server-only` aliases from `vitest.config.ts`.
   - Relevant files:
     - `tests/unit/career-map-engine-generate.test.ts`, `career-map-honesty.test.ts`, `career-map-v2-upgrades.test.ts`, `career-map-ui-result.test.ts`, `career-map-ui-helpers.test.ts`, `career-map-engine-store.test.ts`, `career-map-fixtures.ts`
     - `career-taxonomy-research.test.ts` (asserts 40-50 roles, 12 clusters, no generic titles, `:56-200`)
     - `remapped-routes.test.ts`, `remapped-pages.test.ts`, `remapped-seo.test.ts`
     - `dashboard-map-views.test.ts`, `landing-page-copy.test.ts` (pins "170M", `:105,107,136`)
     - `daily-content-taxonomy.test.ts`, `briefing-rescore.test.ts`, `briefing-news-honesty.test.ts`
   - Run a subset with `pnpm vitest run tests/unit/career-map tests/unit/career-taxonomy-research.test.ts tests/unit/remapped`.
5. **`rm-` design system and discoverability.**
   - Rules (AGENTS.md:54): wrap content in `<div className="rm">`; use `rm-` classes plus a CSS module; no Tailwind on rm pages; `--rm-green` for lines and fills only, `--rm-green-deep` for text; shared pieces in `web/components/remap/*`; stylesheet `web/app/remap.css`.
   - **Sitemap** is generated by `web/app/sitemap.ts`, which revalidates daily (`:15`). New role or index pages must be added there explicitly, as Remapped is (`:44-46`).
   - **Robots** is `web/app/robots.ts`. Its `allow` list needs any new top-level public path (`:10`). `/api/` is disallowed for crawlers.
   - New public pages must also be added to `isPublicRoute` in `web/proxy.ts:11-81`, or signed-out visitors are sent to sign-in.
   - `llms.txt` (`web/public/llms.txt`, 61 lines), `agents.md` and the `.well-known` JSON are **static, hand-edited files**. Tests read them (`tests/unit/remapped-seo.test.ts:68`, `career-switch-90d-pass.test.ts:636-637`, `legal-pages.test.ts:240-246`).
   - `llms.txt:8` and AGENTS.md:7 still say "two alternates"; the product returns three (`shared/career-map.ts:258`).
6. **MCP or agent manifests.**
   - There is **no MCP endpoint**. `web/public/agents.md:7` states "No API keys or MCP server are exposed to agents", which must change when one ships.
   - Manifests: `web/public/.well-known/agent-card.json` (keys: name, description, url, provider, version, capabilities, skills, pricing, selectors, documentation; the `skills[]` list has entries such as `career-map` and `remapped`) and `.well-known/ai-agent.json` (guardrails).
   - The nearest anonymous, rate-limited public API precedent is `/api/career-map(.*)` and `/api/voice-models/public/(.*)` (`proxy.ts:39-40`), with limits in `web/lib/career-map/rate-limit.ts`.
   - A read-only `/api/mcp` would sit beside them. It must be listed in `isPublicRoute`, added to `agent-card.json` skills, and noted in `llms.txt` and `agents.md`.

---

## F. Small facts

- **"170M new jobs".**
  - In the shipped code: only `web/components/landing/landing-content.ts:42` (`LANDING_STATS`, rendered at `landing-page.tsx:93`).
  - Pinned by `tests/unit/landing-page-copy.test.ts:105,107,136`.
  - Also in design and QA files: `thoughts/shared/design/2026-11-25-remap/Main.dc.html`, `thoughts/shared/plans/2026-11-25-career-map-proof-studio.md`, `thoughts/shared/qa/2026-11-25-launch/desktop-findings.{md,json}`, and this research packet.
- **"Backed by N lines" vs the quote list.**
  - Result page: `evidenceCount = map.translations.length` (`career-map-result.tsx:212`), shown at `:256`. The card's quote list is `map.primary.whatCounted`, falling back to translation evidence (`:215-217`), shown at `:338-344`.
  - Dashboard: the same count at `route-career-map-view.tsx:43,63`.
- **Mobile sticky pass bar.**
  - Markup: `career-map-result.tsx:542-557` (label "$99 90-Day Pass" at `:550`).
  - CSS: `web/components/career-map/career-map.module.css:1206-1208` (hidden by default), `:1339-1362` (fixed at ≤768px). Page bottom padding is a fixed 80px (`:1210-1213`).
  - It is always visible on mobile; nothing makes it appear only after the top-match card.
- **Route diagram.** `RouteMap` in `web/components/remap/route-map.tsx` (171 lines).
  - `wrap()` splits a label into at most 2 lines (`:35-50`).
  - Mobile ("tall") layout: `:138-168`, switched by an inline media query at ≤640px (`:86`).
  - **Alternates on mobile are never wrapped** (`lines={[alts[0]]}`, `:166-167`), so long titles overflow the edge.
  - "You were here · {field}" is drawn at about y=140, x=72 (`:155-157`), on top of the route path `M44,120 L112,180` (`:146`). That is the line-over-label fault from the QA audit.
- **Sign-up copy.** `web/app/sign-up/[[...sign-up]]/page.tsx:123` ("Create your account to see which AI roles fit the work you already do…").
- **"What a {title} does".** `web/app/remapped/[slug]/page.tsx:158` (`<h2 className="rm-kicker">What a {destination.title} does</h2>`).
