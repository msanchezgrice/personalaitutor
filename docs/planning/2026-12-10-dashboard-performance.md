# Signed-in Dashboard Performance Audit (2026-12-10)

## Scope and Method

Traced every signed-in route under `/dashboard` (`home`, `course`, `course/[moduleId]`, `map`, `proof`, `proof/site`, `proof/model`, `proof/log`, `proof/lab`, `projects`, `chat`, `profile`, `ai-news`, `updates`, `social`) end-to-end across:

- Middleware (`apps/web/proxy.ts`)
- Layouts (`apps/web/app/layout.tsx`, `apps/web/app/dashboard/layout.tsx`, `apps/web/app/dashboard/loading.tsx`)
- Shared dashboard server loader (`apps/web/app/dashboard/_lib.ts`, `apps/web/lib/auth.ts`, `apps/web/lib/course.ts`, `apps/web/components/dashboard/route-data.ts`)
- Runtime and stores (`apps/web/lib/runtime.ts`, `apps/web/lib/proof/*`, `apps/web/lib/voice-model/*`, `apps/web/lib/build-log/*`, `apps/web/lib/model-lab/*`, `apps/web/lib/badges/resolve-badge.ts`, `apps/web/lib/plan-progress.ts`, `apps/web/lib/readiness-score.ts`, `apps/web/lib/daily-action.ts`, `apps/web/lib/tutor-session.ts`)
- Dashboard API routes (`/api/dashboard/summary`, `/api/auth/session`, `/api/news/recommendations`, `/api/social/drafts/ideas`, `/api/projects/[id]/tutor-session`, `/api/tutor/chat`)
- Client navigation, prefetching, first-paint skeleton overlay, and legacy runtime (`apps/web/components/dashboard-nav-link.tsx`, `apps/web/components/dashboard-route-prefetcher.tsx`, `apps/web/components/dashboard-runtime-shell.tsx`, `apps/web/lib/theme-script.ts`, `apps/web/public/gemini-runtime.js`, `apps/web/app/sign-out/[[...sign-out]]/sign-out-client.tsx`)
- Database schema and indexes (`supabase/migrations/*.sql`)

> Note: No `.env` credentials exist in this worktree, so timings are derived from static code analysis, query-count accounting, and existing production timing comments in `apps/web/app/dashboard/_lib.ts` (e.g., `live 2026-12-09: each ~2s` for `runtimeGetDashboardSummary`).

---

## Ranked Findings (Highest Effect First)

### 1. [P0] `DashboardNavLink` forces a full hard browser reload (`window.location.assign`) on every tab switch right after dashboard boot
- **Where**:
  - `apps/web/components/dashboard-nav-link.tsx:24-67`
  - Triggered automatically by `apps/web/public/gemini-runtime.js:922` (`POST /api/news/recommendations`), `:970` (`POST /api/social/drafts/ideas`), and `:1020-1057` (`primeDashboardDailyData`)
- **Why it is slow**:
  - `DashboardNavLink` wraps `window.fetch` and sets `window.__AITUTOR_DATA_CHANGED_AT = Date.now()` whenever any same-origin `POST`/`PUT`/`PATCH`/`DELETE` to `/api/*` succeeds (ignoring only `/api/analytics`, `/api/telemetry`, `/api/vitals`).
  - Once `__AITUTOR_DATA_CHANGED_AT` is set, clicking **any** sidebar link calls `event.preventDefault(); window.location.assign(href)` — a full hard document navigation that tears down the entire browser context, JS heap, Clerk SDK, PostHog, Next.js Router Cache, and `gemini-runtime.js`, and flashes `<DashboardSkeleton />`.
  - Crucially, `gemini-runtime.js`'s `primeDashboardDailyData()` fires read-only background `POST /api/news/recommendations` and `POST /api/social/drafts/ideas` calls ~300ms after first paint. Neither path is ignored by `DashboardNavLink`, so **every single learner gets pushed into hard-reload mode within 1 second of opening the dashboard**, even without editing anything.
  - Even after real mutations (sending a chat message, toggling a step), a full hard reload is far heavier than soft client navigation + `router.refresh()`.
- **Fix**:
  - Exclude read-only `POST` endpoints (`/api/news/recommendations`, `/api/social/drafts/ideas`) from `isDataChangingRequest`.
  - Replace `window.location.assign(...)` on mutation with soft Next.js navigation (`router.push(target)` + `router.refresh()`) and clear `__AITUTOR_DATA_CHANGED_AT` once the refresh is triggered, while also notifying `gemini-runtime.js` to invalidate its user-scoped summary cache so fresh data loads without tearing down the app shell.
- **Expected effect**: Eliminates full browser teardown/reload on every tab click (saves ~1–3s per navigation and stops the full-screen skeleton flash).
- **Risk**: Low. Soft navigation + `router.refresh()` still re-fetches server state after real mutations.

### 2. [P0] Next.js 16 Client Router Cache (`staleTimes.dynamic = 0`) + eager 9-tab prefetch herd + full-page `DashboardSkeleton` on every revisit
- **Where**:
  - `apps/web/next.config.ts:39-50` (no `experimental.staleTimes`)
  - `apps/web/app/dashboard/layout.tsx:9-11` (`export const dynamic = "force-dynamic"`)
  - `apps/web/app/dashboard/loading.tsx:1-5` (renders full-page `<DashboardSkeleton />` including a fake sidebar)
  - `apps/web/components/dashboard-nav-link.tsx:69` (`<Link prefetch>` on all 9 sidebar links at once)
  - `apps/web/components/dashboard-route-prefetcher.tsx:7-64` (duplicates prefetching on 6 legacy routes, omits `/dashboard/course`, `/dashboard/map`, `/dashboard/proof`, and still prefetches removed `/dashboard/social`)
- **Why it is slow**:
  - In Next.js 16.3.6, `experimental.staleTimes.dynamic` defaults to `0` seconds. Because `/dashboard` is `force-dynamic`, navigating back to a tab visited seconds ago immediately evicts the RSC payload, fires a full server round trip, and paints `<DashboardSkeleton />` over the entire screen (including replacing the real sidebar with a skeleton sidebar).
  - Simultaneously, mounting `<DashboardNavLink prefetch>` on all 9 sidebar links causes Next.js to fire ~9 concurrent dynamic RSC requests on every page load (documented in `_lib.ts:227-228` as saturating the server with 9 simultaneous ~2s summary reads).
- **Fix**:
  - Configure `experimental.staleTimes: { dynamic: 30, static: 180 }` in `apps/web/next.config.ts`. This cache lives strictly in per-tab browser memory (never CDN/shared), is bypassed by `router.refresh()` after real mutations, and is cleared completely on sign-out (`/sign-out` redirects via full page reload to `/`).
  - Change `<DashboardNavLink>` to `prefetch={false}` and trigger `router.prefetch(href)` on hover/focus (`onMouseEnter`/`onFocus`), paired with a deduplicated, gently staggered `DashboardRoutePrefetcher` that covers all visible sidebar routes (`/dashboard`, `/dashboard/course`, `/dashboard/map`, `/dashboard/proof`, `/dashboard/chat`, `/dashboard/projects`, `/dashboard/ai-news`, `/dashboard/updates`, `/dashboard/profile`) once per session without flooding the server on initial paint.
- **Expected effect**: Instant (~0ms) revisited tab switches with zero skeleton flash; removes the 9x concurrent cold-load request storm.
- **Risk**: Low. Browser-memory router cache only; invalidated via `router.refresh()` on mutations and wiped on sign-out.

### 3. [P0] `3N + 1` sequential Supabase query waterfall in `getProjectsByUserFromDb` & sequential queries in `projectFromRow`
- **Where**:
  - `apps/web/lib/runtime.ts:985-1032` (`projectFromRow`, `getProjectsByUserFromDb`)
- **Why it is slow**:
  - Every dashboard page calls `getDashboardServerState()` -> `runtimeGetDashboardSummary()` -> `runtimeListProjectsByUser()` -> `getProjectsByUserFromDb()`.
  - `getProjectsByUserFromDb` queries `projects`, then iterates `for (const row of rows)` calling `await projectFromRow(row)` sequentially.
  - Inside `projectFromRow`, `getProjectArtifacts(row.id)`, `getProjectModuleSteps(row.id)`, and `getBuildLog(row.id)` are also awaited sequentially.
  - A learner with `N` projects pays `1 + 3N` sequential Supabase HTTP round trips on every cold dashboard render or `/api/dashboard/summary` call (e.g., 16 sequential round trips for 5 projects, 31 for 10 projects).
- **Fix**:
  - Parallelize the 3 queries inside `projectFromRow` with `Promise.all` (3 -> 1 round trip for single-project reads).
  - Rewrite `getProjectsByUserFromDb` to fetch all `projects` in 1 query, then fetch all `project_artifacts`, `project_module_steps`, and `build_log_entries` in a single `Promise.all` of 3 `.in("project_id", projectIds)` batch queries, grouping by `project_id` in memory.
- **Expected effect**: Reduces `1 + 3N` sequential round trips to **2 round trips total** regardless of project count (~500ms–1,500ms saved per server render / summary API call).
- **Risk**: Very low. Read-only batching with identical sort orders and output shape.

### 4. [P0] First-paint full-screen skeleton hold (`data-runtime-ready="0"`) on server-rendered tabs + unconditional skeleton wipes in `gemini-runtime.js` + missing client SWR cache
- **Where**:
  - `apps/web/lib/theme-script.ts:23-28` (`isServerRenderedDashboardPath` omits `/dashboard/projects`, `/dashboard/chat`, `/dashboard/profile`, `/dashboard/updates`)
  - `apps/web/public/gemini-runtime.js:2955-2956` (`hydrateChatPage` wipes server-rendered intro with `"Welcome! Loading your workspace context..."` and blocks on `getDashboardSummary` + `fetchActiveTutorSession`)
  - `apps/web/public/gemini-runtime.js:3606-3613` (`hydrateSocialPage` wipes container with `.runtime-skeleton` before checking `readSocialDraftCache`)
  - `apps/web/public/gemini-runtime.js:4390` (`hydrateAiNewsPage` unconditionally calls `renderLoading()` with skeletons before checking `readHomeNewsCache`)
  - `apps/web/public/gemini-runtime.js:2113-2153` (`getDashboardSummary` has no in-memory SWR layer, no in-flight dedupe, and hard-expires after 2 min)
  - `apps/web/public/gemini-runtime.js:1434-1462` (`performSignOut` does not clear user-scoped caches)
  - `apps/web/public/gemini-runtime.js:5923-5933` (`boot()` calls `syncOptionalAuthUi()` -> `GET /api/auth/session` on `/dashboard/map`, `/dashboard/proof`, `/dashboard/course`, `/dashboard/admin/*` even though `dashboardBootstrap` already provided auth + summary!)
  - `apps/web/app/dashboard/updates/page.tsx:33-39` (renders a `"Loading activity feed"` spinner on the server even though `state.summary` already contains all activity events)
- **Why it is slow**:
  - `/dashboard/projects`, `/dashboard/chat`, and `/dashboard/profile` already render real content on the server, yet `theme-script.ts` hides them behind `<DashboardSkeleton />` (`opacity: 0`) until the 244 KB `gemini-runtime.js` downloads, executes, and completes `hydrateCurrentPath()` (up to 4s).
  - On `/dashboard/ai-news`, `/dashboard/social`, and `/dashboard/chat`, `gemini-runtime.js` actively overwrites the DOM with loading skeletons/messages **before** checking cached data already in memory/storage.
  - On `/dashboard/map`, `/dashboard/proof`, and `/dashboard/course`, `boot()` still triggers an uncached `GET /api/auth/session` (which runs `runtimeGetBillingAccessState` + `runtimeGetDashboardSummary` on the server!) even though the SSR HTML already embedded `aitutor-dashboard-bootstrap`.
- **Fix**:
  - Add `/dashboard/projects`, `/dashboard/chat`, `/dashboard/profile`, and `/dashboard/updates` to `isServerRenderedDashboardPath` in `theme-script.ts`.
  - Add an in-memory user-keyed SWR cache in `gemini-runtime.js` (covering dashboard summary, AI news, social drafts, and per-project tutor session, with in-flight deduplication and automatic clearing on sign-out / user switch).
  - Never render skeletons/loading banners when cached data is available for the current user:
    - `hydrateAiNewsPage`: check in-memory/storage cache first; render immediately if present and refresh in background if stale; show `renderLoading()` only on cache miss.
    - `hydrateSocialPage`: check cache first; render shell + drafts directly without skeleton flash when cached.
    - `hydrateChatPage`: immediately render cached transcript + cached tutor session banner (keyed by `data-chat-project-id` / `ctx.projectId`) without replacing the transcript with `"Welcome! Loading your workspace context..."`, then revalidate tutor session in the background.
    - `boot()`: skip `syncOptionalAuthUi()` when `dashboardBootstrap` already authenticated the learner.
    - `performSignOut()` and `SignOutClient`: clear all in-memory + storage user-scoped caches.
  - Server-render the activity feed directly in `apps/web/app/dashboard/updates/page.tsx` from `state.summary` (using the same derivation as `hydrateUpdatesPage`), eliminating the `"Loading activity feed"` spinner on first paint.
- **Expected effect**: Eliminates skeleton flashes across all dashboard tabs, removes redundant `/api/auth/session` server calls on `/dashboard/map`, `/dashboard/proof`, `/dashboard/course`, and makes revisited runtime tabs paint immediately.
- **Risk**: Low. Preserves all `data-*-rendered` markers and `scheduleRouteClobberRecovery` hooks.

### 5. [P1] Sequential waterfalls and duplicate per-request DB queries across `getDashboardServerState`, `loadCourseForLearner`, and dashboard pages/APIs
- **Where**:
  - `apps/web/app/dashboard/_lib.ts:358-395` (`loadCourseForLearner` runs **after** `getSharedDashboardSummary` even though its 7 DB queries only need `billingUser.id`)
  - `apps/web/lib/course.ts:30-60` (`getVoiceModelStatus` and `loadLabProgress` both call `listVoiceModelsForProfile(learnerProfileId)` in the same call)
  - `apps/web/app/dashboard/page.tsx:46-65` (repeats `listAssessmentReportsForProfile` 2x + `getLatestAssessmentReportForProfile` 1x, `listCompletedTutorSessionModuleTitles` 2x, `getStreak` 2x, and `getProofSiteStatus`/`getVoiceModelStatus`/`getBuildLogStatus` 2x)
  - `apps/web/app/dashboard/projects/page.tsx:34-82` (5 sequential awaits after `getDashboardServerState`: `getPlanProgressForProfile` -> `runtimeSyncProjectModuleSteps` [11 DB queries + unconditional DB upsert on every visit!] -> `runtimeListOAuthConnections` [re-fetches profile+skills!] -> `getTutorSessionForProject(active)` -> `getTutorSessionForProject(completed)`)
  - `apps/web/app/dashboard/proof/page.tsx:52-82` (waits for `getDashboardServerState`, then calls `runtimeListProjectsByUser` again even though `state.summary.projects` is already loaded; calls `getProofSite` **4x** across `loadCourseForLearner`, `loadProofStatuses`, direct `getProofSite`, and `listVerifiedBadgesForLearner`; sequentially awaits `listVerifiedBadgesForLearner` [which runs **12 DB queries** inside `getPublicProfileProof`, even when the learner has 0 verified skills!] and `isProofSiteLive`)
  - `apps/web/app/dashboard/map/page.tsx:9-17` (waits for `getDashboardServerState`, then `loadLearnerCareerMap` + `ensureLiveTitleCounts`, then sequentially awaits `loadProofStatuses` — repeating 3 proof queries already done in `loadCourseForLearner`)
  - `apps/web/app/dashboard/course/page.tsx:10-23`, `apps/web/app/dashboard/chat/page.tsx:23-33`, `apps/web/app/dashboard/proof/lab/page.tsx:21-54`, `apps/web/app/dashboard/proof/site/page.tsx:16-26`, `apps/web/app/dashboard/proof/log/page.tsx:17-25`, `apps/web/app/dashboard/proof/model/page.tsx:16-26` (all wait for `getDashboardServerState()` before starting page-specific queries that only need `billingGate.profile.id`)
  - `apps/web/app/api/dashboard/summary/route.ts:14-26`, `apps/web/app/api/auth/session/route.ts:12-36`, `apps/web/app/api/news/recommendations/route.ts:27-48`, `apps/web/app/api/social/drafts/ideas/route.ts:24-43`, `apps/web/app/api/projects/[id]/tutor-session/route.ts:19-23`, `apps/web/app/api/tutor/chat/route.ts:67-78` (all call `runtimeGetBillingAccessState` / `requireBillingAccess` which loads `profile`, then discard `billing.profile` and re-fetch/re-upsert the profile 1–2 more times!)
  - `apps/web/lib/runtime.ts:2477-2486` (`runtimeListOAuthConnections` re-fetches full profile + skills even when passed a UUID `profile.id`)
  - `apps/web/lib/runtime.ts:2522-2563` (`runtimeSyncProjectModuleSteps` does 11 DB queries + unconditional upsert on every `/dashboard/projects` visit even when steps already match)
  - `apps/web/lib/runtime.ts:4234-4320` (`runtimeGenerateSocialIdeas` re-checks billing, re-fetches profile, and runs 3 independent context queries sequentially)
  - `apps/web/lib/runtime.ts:4731-4739` (`runtimeRefreshRelevantNews` re-checks billing when already checked by route)
- **Fix**:
  - Introduce a request-scoped React `cache()` read layer (`apps/web/lib/request-read-cache.ts`) used by read-only dashboard SSR loaders (`getProofSite`, `listVoiceModelsForProfile`, `listBuildLogPosts`, `listModelLabRunsForProfile`, `countModelLabComparesSince`, `getLatestCareerMapForProfile`, `listAssessmentReportsForProfile`, `listCompletedTutorSessionModuleTitles`, `countTutorSessionMilestones`, `getStreak`, `isProofSiteLive`).
  - Parallelize `loadCourseForLearner` DB reads with `getSharedDashboardSummary` inside `getDashboardServerState`, and deduplicate `listVoiceModelsForProfile` inside `loadCourseForLearner`.
  - Short-circuit `listVerifiedBadgesForLearner` when `profile.skills` contains no `"verified"` skill (avoiding 12 queries) and avoid running unused `readiness`/`plan`/`streak`/`gamification` queries when computing badges (only tutor-session completion + optional `proofSite` are used by `buildVerifiedBadgesForLearner`).
  - Make `runtimeSyncProjectModuleSteps` accept an optional already-loaded `project` and skip the DB upsert + re-fetch when existing steps already match `input.steps` (0 DB writes/queries in steady state).
  - Avoid redundant `runtimeFindUserById` in `runtimeListOAuthConnections` when `userId` is already a UUID.
  - Parallelize page-specific loaders with `getDashboardServerState()` (using cached `getDashboardBillingGateState()`) on `map`, `course`, `proof`, `proof/lab`, `proof/site`, `proof/log`, `proof/model`, `projects`, and `chat`.
  - Pass `billing.profile` through `/api/dashboard/summary`, `/api/auth/session`, `/api/projects/[id]/tutor-session`, `/api/tutor/chat`, `runtimeGenerateSocialIdeas`, and `runtimeRefreshRelevantNews`, and parallelize `runtimeGenerateSocialIdeas` context lookups.
- **Expected effect**: Cuts per-request DB queries by 40–70% across every dashboard route and collapses multi-stage waterfalls into 1–2 parallel rounds (~300ms–1,000ms saved on cold SSR renders).
- **Risk**: Low. React `cache()` is strictly per-request (no cross-request or cross-user sharing; in Vitest outside RSC it is a pass-through).

### 6. [P1] Missing Supabase database indexes on 8 frequently queried dashboard tables (causes full table scans on every dashboard request)
- **Where**: `supabase/migrations/20260302160000_initial.sql`, `20260302173000_supabase_runtime_upgrade.sql`, `20260309213000_add_project_artifact_metadata.sql`
- **Why it is slow**: Every `runtimeGetDashboardSummary`, `getProjectsByUserFromDb`, and `isProofSiteLive` query filters by `learner_profile_id` or `project_id` and orders by `created_at` / `updated_at`, yet these tables currently lack matching indexes:
  1. `public.build_log_entries (project_id, created_at asc)` — currently **no index** besides PK (`getBuildLog`, queried on every dashboard load)
  2. `public.project_artifacts (project_id, created_at asc)` — only has `project_artifacts_project_step_key_idx` (`getProjectArtifacts`, queried on every dashboard load)
  3. `public.agent_jobs (learner_profile_id, status, created_at desc)` — only has `(status, created_at)` (`runtimeGetDashboardSummary` pending jobs + `isProofSiteLive`)
  4. `public.agent_job_events (learner_profile_id, created_at desc)` — currently **no index** besides PK (`runtimeGetDashboardSummary` latest events)
  5. `public.onboarding_sessions (learner_profile_id, created_at desc)` — only has GIN index on `acquisition` (`runtimeGetDashboardSummary` onboarding check)
  6. `public.assessment_attempts (learner_profile_id, updated_at desc)` — currently **no index** besides PK (`runtimeGetDashboardSummary` latest assessment check)
  7. `public.social_drafts (learner_profile_id, created_at desc)` — currently **no index** besides PK (`runtimeGetDashboardSummary` social milestones)
  8. `public.daily_update_emails (learner_profile_id, created_at desc)` — currently **no index** besides PK (`getLatestDailyUpdate`)
- **Recommended SQL for owner to apply later (NOT applied here per task rules)**:
  ```sql
  create index concurrently if not exists build_log_entries_project_created_idx
    on public.build_log_entries (project_id, created_at asc);
  create index concurrently if not exists project_artifacts_project_created_idx
    on public.project_artifacts (project_id, created_at asc);
  create index concurrently if not exists agent_jobs_profile_status_created_idx
    on public.agent_jobs (learner_profile_id, status, created_at desc);
  create index concurrently if not exists agent_job_events_profile_created_idx
    on public.agent_job_events (learner_profile_id, created_at desc);
  create index concurrently if not exists onboarding_sessions_profile_created_idx
    on public.onboarding_sessions (learner_profile_id, created_at desc);
  create index concurrently if not exists assessment_attempts_profile_updated_idx
    on public.assessment_attempts (learner_profile_id, updated_at desc);
  create index concurrently if not exists social_drafts_profile_created_idx
    on public.social_drafts (learner_profile_id, created_at desc);
  create index concurrently if not exists daily_update_emails_profile_created_idx
    on public.daily_update_emails (learner_profile_id, created_at desc);
  ```
- **Expected effect**: Eliminates 7–8 sequential scans per dashboard SSR load; increasingly large win as table rows grow.
- **Risk**: None (online `CONCURRENTLY` index creation). Left for owner to run as a migration.

### 7. [P1] In-page dashboard links use raw `<a>` tags instead of Next.js `<Link>`, forcing full browser reloads
- **Where**:
  - `apps/web/app/dashboard/page.tsx:268,325,348,360,389,547,566,578,595`
  - `apps/web/app/dashboard/projects/page.tsx:127,141,263`
  - `apps/web/app/dashboard/proof/site/page.tsx:61`, `proof/model/page.tsx:50,52`, `proof/log/page.tsx:58`, `proof/lab/page.tsx:78`
  - `apps/web/components/dashboard/route-card.tsx:71,74,106,117`, `route-proof-hub.tsx:120,146`, `route-course.tsx:135`, `route-career-map-view.tsx:198,236`
- **Why it is slow**: Clicking cards and CTAs inside `/dashboard` (e.g., "Start Recommended Work", "View All" projects, "Open Proof Studio", "← Proof Studio", "Your course") triggers a full hard browser reload instead of an App Router transition, bypassing the Router Cache and re-downloading/re-executing everything.
- **Fix**: Replace internal `/dashboard/...` `<a>` tags on these dashboard pages/components with Next.js `<Link prefetch={false}>` (keeping exact classes, labels, and `data-analytics-*` attributes).
- **Expected effect**: Converts in-page dashboard clicks from 1–3s hard reloads into fast client transitions (instant when cached).
- **Risk**: Very low.

### 8. [P2] Hidden `SandboxStudio` tab fires 2 redundant `GET` API calls on every `/dashboard/proof` load
- **Where**: `apps/web/components/proof/sandbox-studio.tsx:231-257`, `apps/web/app/dashboard/proof/page.tsx:170`
- **Why it is slow**: On `/dashboard/proof`, Tab 1 ("Website Builder") is active while Tab 2 ("Mini-App Sandbox") is hidden. Because `ProofTabs` mounts all panels in HTML, `SandboxStudio`'s `useEffect` hooks immediately fire `GET /api/proof/sandbox-versions` and `GET /api/proof/sandbox-generate` on every `/dashboard/proof` load even though `initialApp` and `publicPath` were already provided by the server and the user may never open the Sandbox tab.
- **Fix**: Pass `initialAiAvailable` from the server on `/dashboard/proof` so `GET /api/proof/sandbox-generate` is skipped when `initialApp !== undefined && publicPathProp !== undefined && initialAiAvailable !== undefined`, and defer `loadServerVersions()` until the Sandbox container is actually visible (or user interacts with it), using a lightweight check on hidden ancestor / visibility observer.
- **Expected effect**: Eliminates 2 unnecessary authenticated API calls (+ billing/profile DB lookups inside each) on every `/dashboard/proof` load.
- **Risk**: Very low.

### 9. [P2] Render-blocking third-party FontAwesome CSS on `/dashboard`
- **Where**: `apps/web/app/layout.tsx:225,258-263`
- **Why it is slow**: Public pages load FontAwesome asynchronously via `iconFontLoaderScript`, whereas `/dashboard` emits a synchronous render-blocking `<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" />` in `<head>`, stalling first paint whenever `cdnjs.cloudflare.com` is slow or cold.
- **Fix**: Use the non-blocking `iconFontLoaderScript` (or preload + stylesheet swap) consistently, or keep preconnect + async stylesheet load so first paint never blocks on a third-party CDN.
- **Expected effect**: Removes third-party CDN RTT from `/dashboard` First Contentful Paint.
- **Risk**: Low (icons may appear a fraction of a second after text on a cold browser cache, same as public pages today; cached on all subsequent visits).

### 10. [P2] Cold-start & bundle weight: monolithic `runtime.ts` (181 KB), unminified `gemini-runtime.js` (244 KB), and eager Proof Studio client builders (~165 KB)
- **Where**:
  - `apps/web/lib/runtime.ts` (5,304 lines, 181 KB) — imported at top level by almost every dashboard route and API route, pulling in OpenAI, daily-content, social-ideas, PostHog, billing, and the in-memory test store even for lightweight routes.
  - `apps/web/public/gemini-runtime.js` (5,975 lines, 244 KB unminified) — ships landing, onboarding, assessment, talent, and dashboard code in one file parsed on every full load.
  - `apps/web/app/dashboard/proof/page.tsx` — eagerly imports `WebsiteBuilder` (23 KB), `SandboxStudio` (36 KB), `ProofToolConfigurator` + `InteractiveProofTool` + `proof-tool-templates` (~105 KB) in the same client bundle, and `ProofTabs` requires all panels in SSR HTML (tested in `tests/unit/proof-sandbox-website-builder.test.ts`).
  - `apps/web/components/dashboard-runtime-shell.tsx` — rendered inside every `page.tsx` rather than in `app/dashboard/layout.tsx`, which prevents Next.js from keeping the sidebar mounted across route changes when a route is uncached (moving the shell into `dashboard/layout.tsx` requires refactoring per-page `headerTitle`/`headerActions`/`runtimeBootstrap`/`locked` props across 15+ routes).
- **Status**: Documented as medium/higher-risk architectural follow-ups (not refactored in this pass to keep diffs surgical and low-risk).

### 11. [P3] `DashboardLayout` and `RootLayout` dynamic headers & shared catalog caching
- **Where**: `apps/web/app/layout.tsx:217`, `apps/web/app/dashboard/layout.tsx:9-31`, `apps/web/lib/career-catalog/live-counts.ts`
- **Notes**:
  - `app/dashboard/layout.tsx` calls `getDashboardBillingGateState()`, which is already deduplicated per request with `getDashboardServerState()` via React `cache()` in `apps/web/app/dashboard/_lib.ts`.
  - `ensureLiveTitleCounts()` already caches shared catalog title counts in process memory for 24h (`CACHE_TTL_MS = 24 * 60 * 60 * 1000`). Wrapping its DB read with `unstable_cache` (or keeping the 24h in-memory cache) is safe because title counts are public, non-user-specific data.
  - Private per-user data under `/dashboard` and `/api/*` must keep `Cache-Control: private, no-store` (or no shared/CDN caching).

---

## Changes Made

### 1. Client navigation, router cache, and prefetching (Findings #1, #2, #7)
- **`apps/web/components/dashboard-nav-link.tsx`**:
  - Added read-only background `POST` endpoints (`/api/news/recommendations`, `/api/social/drafts/ideas`) to `IGNORED_API_PREFIXES` so `gemini-runtime.js`'s boot prewarms no longer mark dashboard data as mutated.
  - Replaced hard reloads (`window.location.assign`) after genuine mutations with soft client navigation (`router.push` + `router.refresh()`), clearing `__AITUTOR_DATA_CHANGED_AT` and calling `window.__AITUTOR_INVALIDATE_CACHE?.()`.
  - Changed `<Link prefetch>` to `<Link prefetch={false}>` with deduplicated hover/focus prefetching (`onMouseEnter`/`onFocus`) to eliminate the 9-request prefetch storm on initial dashboard load.
- **`apps/web/next.config.ts`**:
  - Added browser-only `experimental.staleTimes: { dynamic: 30, static: 180 }` so revisited dynamic dashboard tabs paint immediately from the browser's Next.js Router Cache without flashing `<DashboardSkeleton />`. Never shared/CDN; invalidated by `router.refresh()` on real mutations and cleared on sign-out.
- **`apps/web/components/dashboard-route-prefetcher.tsx`**:
  - Updated prefetch order to cover all visible sidebar routes (`/dashboard`, `/dashboard/course`, `/dashboard/map`, `/dashboard/proof`, `/dashboard/chat`, `/dashboard/projects`, `/dashboard/ai-news`, `/dashboard/updates`, `/dashboard/profile`), dropped hidden `/dashboard/social`, deduplicated routes already prefetched in the current session, and staggered gently after first paint (`1200ms` initial delay, `700ms` spacing).
- **`apps/web/app/dashboard/page.tsx`, `apps/web/app/dashboard/projects/page.tsx`, `apps/web/app/dashboard/proof/{site,model,log,lab}/page.tsx`, `apps/web/components/dashboard/route-{card,proof-hub,course,career-map-view}.tsx`**:
  - Converted internal `/dashboard/...` `<a href>` links to Next.js `<Link prefetch={false}>` so in-page clicks stay inside the App Router instead of forcing full browser reloads.

### 2. Eliminating `3N + 1` queries, redundant writes, and duplicate profile lookups (Findings #3, #5)
- **`apps/web/lib/runtime.ts`**:
  - Parallelized `getProjectArtifacts`, `getProjectModuleSteps`, and `getBuildLog` inside `projectFromRow` (`Promise.all`).
  - Replaced the `1 + 3N` sequential loop in `getProjectsByUserFromDb` with 1 `projects` query + 1 `Promise.all` of 3 `.in("project_id", projectIds)` batch queries (2 round trips total regardless of project count).
  - Updated `runtimeListOAuthConnections` to query `oauth_connections` directly when passed a UUID `profile.id` instead of re-fetching `runtimeFindUserById`.
  - Updated `runtimeSyncProjectModuleSteps` to accept an optional preloaded `project` and short-circuit with `projectModuleStepsAlreadySynced` (0 DB writes / 0 re-reads when steps already match), parallelizing remaining reads/writes when an update is needed.
  - Updated `runtimeGenerateSocialIdeas` and `runtimeRefreshRelevantNews` to accept pre-checked `billing`, reuse `billing.profile` in `runtimeGetDashboardSummary`, and parallelize independent context lookups.
- **`apps/web/app/api/dashboard/summary/route.ts`, `apps/web/app/api/auth/session/route.ts`, `apps/web/app/api/news/recommendations/route.ts`, `apps/web/app/api/social/drafts/ideas/route.ts`, `apps/web/app/api/projects/[id]/tutor-session/route.ts`, `apps/web/app/api/tutor/chat/route.ts`**:
  - Reused the `billing` / `billing.profile` already returned by `runtimeGetBillingAccessState` / `requireBillingAccess` instead of re-fetching/re-upserting the profile on the same request.

### 3. Per-request React `cache()` deduplication and parallelized page loaders (Finding #5)
- **Request-scoped React `cache()` added to read-only store functions** (active strictly within a single RSC render pass; pass-through in API routes and Vitest):
  - `apps/web/lib/proof/site-store.ts` (`getProofSite`)
  - `apps/web/lib/proof/site-publication.ts` (`isProofSiteLive`)
  - `apps/web/lib/voice-model/store.ts` (`listVoiceModelsForProfile`)
  - `apps/web/lib/build-log/store.ts` (`listBuildLogPosts`)
  - `apps/web/lib/model-lab/store.ts` (`listModelLabRunsForProfile`, `countModelLabComparesSince`)
  - `apps/web/lib/career-map/store.ts` (`getLatestCareerMapForProfile`)
  - `apps/web/lib/anonymous-assessment.ts` (`listAssessmentReportsForProfile`, `getLatestAssessmentReportForProfile` derived from the cached history list)
  - `apps/web/lib/tutor-session.ts` (shared `listTutorSessionSummaryRowsCached` powering both `countTutorSessionMilestones` and `listCompletedTutorSessionModuleTitles` in 1 query)
  - `apps/web/lib/daily-action.ts` (`getStreak`)
- **`apps/web/lib/course.ts` & `apps/web/app/dashboard/_lib.ts`**:
  - Split `loadCourseSignalsForLearner` (cached per request) + `buildCourseForLearnerFromSignals` so `getDashboardServerState` runs course signals in parallel with `getSharedDashboardSummary`.
- **`apps/web/lib/badges/resolve-badge.ts`**:
  - Short-circuited `listVerifiedBadgesForLearner` immediately when `profile.skills` has no `"verified"` candidates (saves 12 DB queries), and when verified candidates exist, fetches only the tutor-session signals actually used by `buildVerifiedBadgesForLearner` instead of all 12 queries in `getPublicProfileProof`.
- **`apps/web/app/dashboard/{projects,proof,map,course,chat}/page.tsx` & `apps/web/app/dashboard/proof/{site,model,log,lab}/page.tsx`**:
  - Used request-cached `getDashboardBillingGateState()` to launch page-specific queries in parallel with `getDashboardServerState()` instead of sequentially after it.
  - On `/dashboard/proof`, reused `state.summary?.projects` instead of calling `runtimeListProjectsByUser` a second time, passed `targetRole` to `listVerifiedBadgesForLearner`, and passed `initialAiAvailable` to `SandboxStudio`.
  - On `/dashboard/projects`, passed preloaded `activeProject` into `runtimeSyncProjectModuleSteps` and parallelized `oauthConnections` and both `getTutorSessionForProject` calls.

### 4. Eliminating unnecessary skeletons, adding user-scoped SWR client cache, and non-blocking assets (Findings #4, #8, #9)
- **`apps/web/lib/theme-script.ts`**:
  - Added `/dashboard/projects`, `/dashboard/chat`, `/dashboard/profile`, and `/dashboard/updates` to `isServerRenderedDashboardPath` so they paint immediately without waiting behind the full-screen `DashboardSkeleton` hold.
- **`apps/web/app/dashboard/updates/page.tsx`**:
  - Server-rendered the Activity Log entries directly from `state.summary` (eliminating the `"Loading activity feed"` spinner on first paint).
- **`apps/web/public/gemini-runtime.js` & `apps/web/app/sign-out/[[...sign-out]]/sign-out-client.tsx`**:
  - Added a strictly user-keyed in-memory SWR cache (`MEMORY_CACHE_BY_USER`) for `/api/dashboard/summary` (2 min fresh, 10 min SWR) and `/api/projects/{id}/tutor-session` (1 min fresh, 10 min SWR) with in-flight promise deduplication.
  - Cleared in-memory + storage caches on user switch, `performSignOut()`, and `SignOutClient` (`window.__AITUTOR_CLEAR_CACHES`), and exposed `window.__AITUTOR_INVALIDATE_CACHE` for genuine mutations.
  - Updated `boot()` to skip the redundant `GET /api/auth/session` (`syncOptionalAuthUi`) when `aitutor-dashboard-bootstrap` already authenticated the learner, and updated `routeHydrate()` to ingest fresh SSR bootstrap payloads on client navigation.
  - Removed unconditional skeleton/loading overwrites before cache checks in `hydrateAiNewsPage`, `hydrateSocialPage`, and `hydrateChatPage`; `hydrateChatPage` now renders cached transcript + cached tutor session immediately and revalidates the tutor session in the background.
- **`apps/web/components/proof/sandbox-studio.tsx`**:
  - Skipped redundant mount `GET /api/proof/sandbox-generate` when `initialApp`, `publicPath`, and `initialAiAvailable` are provided by SSR, and deferred `GET /api/proof/sandbox-versions` while mounted inside a hidden `ProofTabs` panel until the learner activates the Sandbox tab.
- **`apps/web/app/layout.tsx`**:
  - Switched `/dashboard` to use the same non-blocking `iconFontLoaderScript` as public pages so first paint never blocks on `cdnjs.cloudflare.com`.

### 5. Tests added / updated
- **`tests/unit/dashboard-performance.test.ts`** (new): unit tests covering `isDataChangingRequest`, soft navigation, `projectModuleStepsAlreadySynced`, `listVerifiedBadgesForLearner` short-circuit, `gemini-runtime.js` user-scoped SWR cache + sign-out clearing + cache-first rendering (no skeleton flash) + skipped `/api/auth/session`, `/dashboard/updates` SSR, and `next.config.ts` `staleTimes`.
- **`tests/unit/admin-first-paint.test.ts`** (updated): updated first-paint assertions to reflect that `/dashboard/projects`, `/dashboard/chat`, `/dashboard/profile`, and `/dashboard/updates` now paint without waiting for `gemini-runtime.js`, while `/dashboard/ai-news` and `/dashboard/social` retain the hold.

### Files Touched (45 total)
- `apps/web/next.config.ts`
- `apps/web/app/layout.tsx`
- `apps/web/app/sign-out/[[...sign-out]]/sign-out-client.tsx`
- `apps/web/app/dashboard/_lib.ts`
- `apps/web/app/dashboard/page.tsx`
- `apps/web/app/dashboard/chat/page.tsx`
- `apps/web/app/dashboard/course/page.tsx`
- `apps/web/app/dashboard/map/page.tsx`
- `apps/web/app/dashboard/projects/page.tsx`
- `apps/web/app/dashboard/updates/page.tsx`
- `apps/web/app/dashboard/proof/page.tsx`
- `apps/web/app/dashboard/proof/site/page.tsx`
- `apps/web/app/dashboard/proof/model/page.tsx`
- `apps/web/app/dashboard/proof/log/page.tsx`
- `apps/web/app/dashboard/proof/lab/page.tsx`
- `apps/web/app/api/auth/session/route.ts`
- `apps/web/app/api/dashboard/summary/route.ts`
- `apps/web/app/api/news/recommendations/route.ts`
- `apps/web/app/api/projects/[id]/tutor-session/route.ts`
- `apps/web/app/api/social/drafts/ideas/route.ts`
- `apps/web/app/api/tutor/chat/route.ts`
- `apps/web/components/dashboard-nav-link.tsx`
- `apps/web/components/dashboard-route-prefetcher.tsx`
- `apps/web/components/dashboard/route-card.tsx`
- `apps/web/components/dashboard/route-career-map-view.tsx`
- `apps/web/components/dashboard/route-course.tsx`
- `apps/web/components/dashboard/route-proof-hub.tsx`
- `apps/web/components/proof/sandbox-studio.tsx`
- `apps/web/lib/runtime.ts`
- `apps/web/lib/course.ts`
- `apps/web/lib/theme-script.ts`
- `apps/web/lib/anonymous-assessment.ts`
- `apps/web/lib/daily-action.ts`
- `apps/web/lib/tutor-session.ts`
- `apps/web/lib/badges/resolve-badge.ts`
- `apps/web/lib/build-log/store.ts`
- `apps/web/lib/career-map/store.ts`
- `apps/web/lib/model-lab/store.ts`
- `apps/web/lib/proof/site-store.ts`
- `apps/web/lib/proof/site-publication.ts`
- `apps/web/lib/voice-model/store.ts`
- `apps/web/public/gemini-runtime.js`
- `docs/planning/2026-12-10-dashboard-performance.md`
- `tests/unit/admin-first-paint.test.ts`
- `tests/unit/dashboard-performance.test.ts`

### What Was Intentionally Not Done (and Why)
- **Database migrations / index creation (Finding #6)**: Excluded per task rules ("do not run migrations"). Exact `CREATE INDEX CONCURRENTLY IF NOT EXISTS` statements are documented above for the owner to apply in Supabase.
- **Moving `DashboardShell` from individual `page.tsx` files into `app/dashboard/layout.tsx`**: Would require refactoring per-page `headerTitle`, `headerSubtitle`, `headerActions`, `decor`, `locked`, and `runtimeBootstrap` props into client context/slots across 15+ routes; higher risk of hydration/UI regressions, and `experimental.staleTimes` + soft navigation already eliminates the sidebar skeleton flash on revisits.
- **Splitting `apps/web/lib/runtime.ts` (5,304 lines) or minifying/splitting `apps/web/public/gemini-runtime.js` (5,975 lines)**: Large structural refactor with high surface area and multiple existing source-reading unit tests (`dashboard-clobber-recovery.test.ts`, `ai-news-clobber-recovery.test.ts`, `dashboard-nav.test.ts`). Worth doing as a dedicated follow-up after verifying these wins in production.
- **Lazy-mounting `ProofTabs` panels (`WebsiteBuilder`, `SandboxStudio`, `ProofToolConfigurator`)**: `tests/unit/proof-sandbox-website-builder.test.ts` explicitly asserts that `ProofTabs` keeps every panel rendered in SSR HTML. Instead, we eliminated `SandboxStudio`'s hidden-tab mount API fetches without altering SSR HTML.
- **Replacing `getDashboardServerState`'s `force-dynamic` with shared/ISR caching**: Private per-user data must never enter a shared or CDN cache.

---

## Pass 2 (2026-12-10): Review Fixes & Production Database Follow-Up

### Part A. Review Defects Fixed

1. **Bootstrap re-apply cache poisoning (`apps/web/app/dashboard/_lib.ts`, `apps/web/app/api/{dashboard/summary,auth/session}/route.ts`, `apps/web/public/gemini-runtime.js`)**
   - Stamped `DashboardRuntimeBootstrap` and both `/api/dashboard/summary` and `/api/auth/session` responses with server `generatedAt: Date.now()` and `summaryScope` (`"full"` or `"lean"`).
   - `routeHydrate()` now calls `applyAuthData(navBootstrap, "server_bootstrap_nav")`. `shouldAcceptBootstrapData()` rejects any soft-navigation bootstrap that lacks `generatedAt`, replays an already-seen `generatedAt`, is `<= lastServerTs`, or was rendered at/before `lastInvalidatedAt + serverClockOffsetMs` (so Back/Forward or `staleTimes.dynamic: 30` never resurrects stale pre-mutation data). Lean bootstraps never overwrite fresh full summaries.
2. **Stale dynamic pages after mutations via plain `<Link>` (`apps/web/components/dashboard-nav-link.tsx`, `apps/web/components/dashboard-route-prefetcher.tsx`)**
   - `watchDataChanges()` now calls `activeRouter.refresh()` immediately whenever a real same-origin mutating `/api/*` request succeeds (`response.ok`), clears `prefetchedOnIntent` + `prefetchedThisSession`, and calls `window.__AITUTOR_INVALIDATE_CACHE?.()`. In Next.js 16.3.6 (`refresh-reducer.js`), `router.refresh()` synchronously increments both `currentSegmentCacheVersion` and `currentBfCacheVersion`, invalidating every cached dynamic/prefetched route so plain `<Link>` navigations and Back/Forward always fetch fresh server data.
3. **Silent 1,000-row truncation in batched project queries (`apps/web/lib/supabase-paging.ts`, `apps/web/lib/runtime.ts`)**
   - Extracted `fetchAllPagedRows()` (`.range(from, to)` looping in 1,000-row pages only when a full page returns) and applied it to all three `.in("project_id", projectIds)` queries (`project_artifacts`, `project_module_steps`, `build_log_entries`) with deterministic `id` tie-breaker ordering. Keeps 1 query per table for normal learners while guaranteeing newest entries are never silently cut.
4. **`/dashboard/profile` late overwrite & cleared bio reset (`apps/web/app/dashboard/profile/page.tsx`, `apps/web/public/gemini-runtime.js`)**
   - Server-rendered all 5 form values (including `data:image/` uploaded-avatar parity) and marked the form `data-profile-ssr-filled="1"`.
   - `hydrateProfilePage()` now tracks user edits (`input` listener, `document.activeElement`, and `el.value !== el.defaultValue`) and skips overwriting any touched field (including a user-cleared empty bio `""`). On `Save Changes`, syncs `defaultValue`, clears touched markers, updates `ctx`, and invalidates the summary cache.
5. **Tutor-session background revalidation not refetching (`apps/web/public/gemini-runtime.js`)**
   - `hydrateChatPage()` now checks fresh (`<= 60s`) vs stale (`60s–10m`) tutor-session cache and passes `{ forceRefresh: true }` to `fetchActiveTutorSession(sessionProject.id, { forceRefresh: true })` whenever the cache is stale or absent, updating the banner, subtitle, and divider when fresh data arrives.
6. **Summary SWR never re-rendering & overly wide 10-min stale window (`apps/web/public/gemini-runtime.js`)**
   - Reduced `SUMMARY_CACHE_TTL_MS` from 120s to 30s and `SUMMARY_STALE_TTL_MS` from 600s to 120s.
   - Added `summaryFingerprint()` and per-path `SUMMARY_REVALIDATE_LISTENERS`. When background revalidation returns a different summary while still on the same tab, `updateSharedUserUi()` and the active view's re-render callback update the DOM without duplicating event listeners.
7. **Slower first tab switches from partial `router.prefetch` (`apps/web/components/dashboard-nav-link.tsx`, `apps/web/components/dashboard-route-prefetcher.tsx`)**
   - Verified directly in `apps/web/node_modules/next/dist/client/components/app-router-instance.js` (Next 16.3.6): `router.prefetch(href)` defaults to `PrefetchKind.AUTO` (`FetchStrategy.PPR` -> `LoadingBoundary` on dynamic routes, prefetching only `app/dashboard/loading.tsx`), whereas `router.prefetch(href, { kind: "full" as PrefetchKind, onInvalidate })` uses `FetchStrategy.Full`.
   - Kept `<Link prefetch={false}>` to prevent the 9-request mount herd, upgraded hover/focus prefetch in `DashboardNavLink` to `{ kind: "full", onInvalidate }`, and gently staggered full prefetches for the top 3 adjacent tabs in `DashboardRoutePrefetcher` (1.2s initial delay, 900ms spacing, `requestIdleCallback`, re-armed via `onInvalidate`).
8. **`router.push(); router.refresh()` stale target flash (`apps/web/components/dashboard-nav-link.tsx`)**
   - Verified in Next 16.3.6 `app-router-instance.js`: `push()` followed by `refresh()` commits the cached target first (flashing stale UI), whereas `refresh()` runs `refreshReducer` synchronously (invalidating segment cache + BFCache) and the immediately following `push()` supersedes the pending refresh fetch and navigates cleanly. Reversed fallback click order in `handleDirtyDashboardNavClick` to `router.refresh(); router.push(target)`.
9. **Behavior tests replacing source greps (`tests/unit/dashboard-performance.test.ts`)**
   - Replaced source-reading greps with real execution tests: `watchDataChanges` + `handleDirtyDashboardNavClick` + `prefetchDashboardHref`, `fetchAllPagedRows` >1,000-row pagination, VM execution of actual `apps/web/public/gemini-runtime.js` (covering A.1, A.4, A.5, A.6, and sign-out clearing), worker `selectProfilesNeedingMemoryRefresh` (B.1), and lean `runtimeGetDashboardSummary` (B.4).

---

### Part B. Production Database Findings & Fixes

#### B.1 Root cause of 946k `agent_jobs` and 2.05M `agent_job_events` for ~180 users
- **Mechanism**: `apps/worker/src/index.ts` runs `runSchedulers()` every 60s (`SCHEDULER_POLL_MS = 60000`) and claims up to 5 jobs every 2.5s (`120 jobs/min`). `queueMemoryRefreshJobs()` fetched the 60 most recently updated profiles, ran **60 sequential queries/min** (`86,400/day`) against `agent_jobs`, and whenever no active `memory.refresh` job existed (~every 60s once finished), enqueued 60 new `memory.refresh` jobs (**up to 3,600 jobs/hr = 86,400 jobs/day**).
- **Event amplification**: `processClaimedJob()` inserted **2 `agent_job_events` rows per job** (`job.running` + `job.completed`, more on retries), explaining the exact ~2.17× ratio (946k jobs -> 2.05M events). Those events also pushed real user events out of `runtimeGetDashboardSummary`'s `.limit(20)` window.
- **Usefulness when idle**: `processMemoryRefreshJob()` only materializes `agent_memory.refresh_slot` (read solely by `runtimeGenerateSocialIdeas`), so refreshing unchanged learners every minute did zero useful work while creating ~854 MB of table bloat.
- **Fix (`apps/worker/src/memory-refresh-policy.ts`, `apps/worker/src/index.ts`)**:
  - Replaced the 60 sequential queries/min with **1 batched parallel round** (`.in("learner_profile_id", profileIds)`) reading active `memory.refresh` jobs, `agent_memory.refresh_slot`, `projects`, `user_skill_evidence`, and `assessment_attempts`, plus a single batch `.insert(...)`.
  - Queues `memory.refresh` only when no active job exists AND either the learner has never been refreshed or their profile/projects/skills/assessments changed after `refreshed_at` AND at least `MEMORY_REFRESH_MIN_INTERVAL_MS` (default 6h) has elapsed.
  - Skips inserting `job.running` / `job.completed` noise events for scheduler-triggered `memory.refresh` (`reason === "scheduler_refresh_slot"`), while preserving failure/retry events and all user-triggered job events unchanged.
  - Gated `refreshRelevantNews()` with a 6h freshness check so it stops deleting and re-inserting the same 3 static global `news_insights` rows every 60s.

#### B.2 Dashboard & API query audit + Pass 2 index migration
- Audited all dashboard and API queries against `agent_jobs`, `agent_job_events`, `daily_update_emails`, and other growing tables:
  - **`agent_jobs` proof/sandbox/publish queries** (`sandbox-store.ts`, `website-store.ts`, `site-publication.ts`): filter on `(learner_profile_id, type, status)` ordered by `created_at desc`. Pass 1's `(learner_profile_id, status, created_at desc)` lacks `type`, forcing heap scans across thousands of completed `memory.refresh` rows per learner. Added `.eq("status", "completed")` to `reserveSandboxAiGeneration` and added `agent_jobs_profile_type_status_created_idx` in the new migration.
  - **`agent_job_events` project stream** (`GET /api/projects/[id]/events` -> `runtimeListProjectEvents`): polls every 1s by `project_id` with **no index on `project_id`** on a 2.05M-row table. Added partial index `agent_job_events_project_created_idx (project_id, created_at asc) where project_id is not null` and reused `access.billing?.profile` in the route.
  - **`agent_job_events` FK cascade** (`job_id references agent_jobs(id) on delete cascade`): had no index on `job_id`, so pruning old `agent_jobs` would seq-scan 2.05M `agent_job_events` rows per batch. Added `agent_job_events_job_id_idx (job_id)`.
  - **`select("*")` & unbounded limits**: replaced `.select("*")` with explicit column lists in `apps/web/lib/runtime.ts` (`onboarding_sessions`, `assessment_attempts`, `oauth_connections`) and added `.limit(50)` to `pendingJobs`.
  - **`count: "exact"` audit**: `daily_actions` (`countCompletedDailyActions`) uses `daily_actions_completed_idx` and is needed for exact XP on Home/Updates (now skipped entirely on all 17 lean dashboard routes); `model_lab_runs`, `model_lab_compares`, `career_maps`, `voice_model_runs`, and `anonymous_rate_limit_events` exact counts enforce caps on indexed columns on write/admin paths only.
- **New migration (NOT run here)**: `supabase/migrations/20261210200000_dashboard_read_indexes_pass2.sql` (3 `CREATE INDEX CONCURRENTLY IF NOT EXISTS` statements, one per index).

#### B.3 Retention proposal SQL (NOT a migration, NOT run)
- Written to `docs/planning/2026-12-10-db-retention-proposal.sql` with read-only dry-run estimates, ordered batched deletes (`daily_update_emails` duplicates for default profile -> `agent_job_events` for old `memory.refresh` jobs -> completed `memory.refresh` `agent_jobs` > 7d), `VACUUM (VERBOSE, ANALYZE)`, and optional `REINDEX CONCURRENTLY` / maintenance-window `VACUUM FULL` steps.

#### B.4 Skipping event, job, daily-update, and gamification queries on non-displaying pages
- Added `scope?: "full" | "lean"`, `includePendingJobs`, and `includeDailyUpdate` to `runtimeGetDashboardSummary` and `getDashboardServerState`.
- Switched 17 dashboard routes (`course`, `course/[moduleId]`, `map`, `proof`, `proof/{site,model,log,lab}`, `projects`, `chat`, `profile`, `ai-news`, `social`, and all 5 `admin/*` pages) to `summaryScope: "lean"`, skipping 9 DB queries per render (`daily_update_emails`, `agent_jobs`, `agent_job_events`, `onboarding_sessions`, `assessment_attempts`, `social_drafts`, `daily_actions`, `learner_streaks`, `module_tutor_sessions`).
- `/dashboard/updates` skips `daily_update_emails` and `agent_jobs`; `/dashboard` skips `agent_jobs` (`pendingJobs` is never displayed in dashboard UI).

#### B.5 Ranked Remaining Data-Layer Bottlenecks (Highest Effect First)
1. **Sequential Supabase HTTP round-trip chain in billing gate (`gateMs` ~270–510ms on prod)**:
   - On cold renders, `getDashboardBillingState` chains: `getAuthSeed()` (Clerk `currentUser()` on cold lambda) -> `getOrCreateProfile()` (`learner_profiles` lookup, optional `UPDATE`, then sequential `user_skill_evidence` read) -> `Promise.all([listBillingPasses, getRawBillingSubscription])` -> `linkAnonymousAssessmentsToProfile` / `linkCareerMapsForLearner` -> `getDashboardServerState` (`projects` -> 3 child tables).
   - In Pass 2 we collapsed `getProfileRowById`'s 2-RTT non-UUID Clerk fallback into 1 parallel RTT (`Promise.all`), saving 1 RTT immediately. Further gain: parallelize `getSkillsForProfile(existing.id)` with `listBillingPasses(existing.id)` and `getRawBillingSubscription(existing.id)` inside `runtimeGetBillingAccessState` (1 fewer sequential RTT on every dashboard & API request).
2. **Physical table/index bloat (~854 MB across 3 tables) evicting hot pages from Postgres `shared_buffers`**:
   - Until `docs/planning/2026-12-10-db-retention-proposal.sql` + `VACUUM` / `REINDEX` runs, ~3.4M dead/noise rows occupy RAM and increase index depth and I/O even with indexes present.
3. **Vercel-to-Supabase per-query HTTP overhead (PostgREST over HTTPS)**:
   - Each remaining sequential stage costs ~40–80ms of network RTT. Consolidating the cold dashboard bootstrap into a single Postgres RPC (returning profile + skills + billing + projects in 1 round trip) would cut server render time from ~250–400ms to <100ms.
4. **Unconditional `learner_profiles` writes inside `getOrCreateProfile` when Clerk `seed.name` or rotating Clerk `avatarUrl` differs**:
   - Lines 757 & 790 in `apps/web/lib/runtime.ts` trigger a sequential `UPDATE learner_profiles` on every dashboard load whenever a learner edited their display name in-app (diverging from Clerk) or Clerk rotates an image URL. Left untouched here to avoid changing profile-sync semantics without explicit approval.
5. **Static/public `agent_jobs` storage pattern for Proof Website & Sandbox**:
   - `proof_site.website`, `proof_sandbox.app`, `proof_sandbox.version`, and `proof_site.publish` share `agent_jobs` with background worker queues. Covered by `agent_jobs_profile_type_status_created_idx` now, and long-term cleaner as dedicated columns/tables (e.g. `proof_sites.published_at`).

