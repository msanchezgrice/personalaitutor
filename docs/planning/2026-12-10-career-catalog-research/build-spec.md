# Build spec — real-title catalog, résumé updater, public tools (2026-12-10)

Read with: `README.md` (research), `qa-audit.md`, `engine-analysis.md` (code map with path:line), `catalog-seed.json` (the family list and counts). This file is the contract between work packages. If something here conflicts with the code you find, stop and report instead of guessing.

## Owner's decisions (do not relitigate)

1. **Real titles only.** Every title shown to a person must be a string employers post. No coined titles.
2. **Not every job is renamed.** A product manager is usually still a "Product Manager"; a performance marketer is still a "Performance Marketing Manager". The product must be able to say "your title is still the title; here is how the work under it changed". AI-prefixed versions of an existing job ("AI Product Manager") are held back unless the résumé shows both the base job and AI work.
3. **Broader than AI jobs.** The catalog covers any modern role with real demand, including non-AI growth roles (data center technician, revenue cycle specialist).
4. **Posting counts come from treg** (Hirebase index) with a product-specific token (`TREG_TOKEN`).
5. **Résumé updater**: show, for each old résumé line, what that task is called now, the line rewritten in current wording, and what tool or skill postings now expect. Especially useful for junior and mid-level people. Ships inside the map and as a free public tool.
6. **Ship public tools and search content**: role pages, a job-title index, job search by role family, the résumé updater, a public MCP server.

## Honesty rules (in addition to AGENTS.md)

- A count is always shown with its date and never without the words that say what it is: US postings in the last 30 days whose title contains these words, from one job index. Never "open jobs", never "demand".
- A rewritten résumé line may change wording only. It may not add a tool, a number, a scope, a seniority, an outcome or AI use that the person did not write. "What postings expect" is always phrased as an expectation, never as something the person did.
- No invented statistics. Any number in public copy comes from the counts table/snapshot or from a source cited on the page.
- A title under 25 postings is never a headline. A posted-as string under 10 is not shown.

## 1. Catalog model (`packages/shared/src/career-catalog/`)

```ts
type CareerField =
  | "ai" | "engineering" | "product" | "marketing" | "sales" | "customer"
  | "operations" | "supply-chain" | "finance" | "hr" | "legal" | "healthcare"
  | "education" | "public-sector" | "it-data" | "creative" | "trades" | "retail";

type CareerRoleFamily = {
  id: string;                       // kebab-case, stable forever
  field: CareerField;
  headline: string;                 // the posted title we lead with
  alsoPostedAs: string[];           // other posted strings for the same job
  kind: "new" | "reshaped" | "growth";
  //   new      = a title that barely existed five years ago
  //   reshaped = a long-standing title whose tasks have changed
  //   growth   = a long-standing title with measured hiring growth
  reach: "open" | "stretch" | "advanced";
  baseFamilyId?: string;            // for AI-specialised titles: the job you need first
  barrier?: string;                 // one plain sentence; required for stretch and advanced
  blurb: string;                    // one sentence: what the job is, as postings describe it
  line: CareerMapLineId;            // keep the existing line concept (see career-map.ts)
  careerPathId: CareerPathId;       // keep: feeds the course-switch suggestion
  signals: string[];                // scorer keywords and phrases (lowercase)
  sourceBackgrounds: string[];      // titles people commonly come from
  coreCapabilities: string[];       // 3–6
  typicalGaps: string[];            // 3–4 concrete things to learn first
  taskVocabulary: TaskVocabularyEntry[]; // 5–8, see §4
  newsTerms: string[];              // 4–8 multi-word phrases for the news filter
  blsSocCode?: string; blsOccupationTitle?: string;
  honestObstacleNote?: string;
  legacyIds: string[];              // retired ids that now resolve here
};

type TaskVocabularyEntry = {
  then: string;            // how the task was written on an older résumé ("Pulled weekly sales reports in Excel")
  postedAs: string;        // what postings call the task now ("pipeline reporting and forecasting")
  expectedTools: string[]; // 1–4 specific products or skills postings name ("Salesforce reports", "Power BI")
  whatChanged: string;     // one sentence: what software now does, what the person still does
};
```

- `catalog-seed.json` fixes `id`, `field`, `headline`, `alsoPostedAs`, `kind`, `reach`, `baseFamilyId` and `legacyIds` for every family. Do not rename ids or change headlines; propose changes in your report.
- Counts are **not** hand-typed in the family data. `counts-snapshot.json` (title → `postings30d`, plus `checkedAt` and `source`) is generated from `catalog-seed.json`'s `counts` and later by the count job (§5). `getTitleCount(title)` reads it.
- Derived, tested rules:
  - every `headline` has a count ≥ 25; a family whose headline is 25–99 is flagged `thin`;
  - `alsoPostedAs` strings with a count under 10 (or no count) are filtered out at read time;
  - `stretch` and `advanced` families have a `barrier`; `baseFamilyId` points at an existing family;
  - every legacy id (the 83 ids in `career-map.ts` + `career-taxonomy-research.ts`) is either a live family id or appears in exactly one `legacyIds`.
- **Back-compat (engine-analysis §B).** `getCareerMapTitle(id)` must keep answering for every old id. A retired id resolves to its replacement family and reports `{ retired: true, legacyTitle }` so old maps render with the real title and a one-line note. Only live family ids are accepted for new maps (`CAREER_MAP_TITLE_IDS`, the zod refine, the prompt).
- Public helpers (pure, tested, no I/O):
  - `scoreFamilies(text, { limit })` — keyword scorer over **all** families (replaces the 50-role scorer);
  - `findFamilyByTitle(title)` — exact/normalised match of a person's own title against `headline` + `alsoPostedAs` across families (drives "same title" and the title translator);
  - `buildJobSearchLinks(title, { location? })` — LinkedIn (`keywords="<title>"`, last 30 days), Indeed (`q=title:("<title>")`), Google (`"<title>" jobs`); exact quoted title, no model-written strings;
  - `formatPostingCount(title)` → `{ count, checkedAt, label }` with the honest label.

## 2. Matching (apps/web/lib/career-map/generate.ts)

- Candidates: top families from `scoreFamilies`, plus the family that matches the person's own most recent title if `findFamilyByTitle` finds one.
- The model picks `titleId` only from live family ids and `postedTitle` only from that family's `headline`/`alsoPostedAs`. Code rejects anything else. The model no longer writes search queries; links are built in code from `postedTitle` and up to two other posted strings.
- New optional fields on each role in the map (old maps stay valid): `postedTitle`, `moveType: "same-title" | "adjacent" | "new-title"`.
  - `same-title`: the family that contains the person's own title. If it exists it must be one of the four roles, and the prompt says not to rename a job that has not been renamed.
  - `new-title` is only for `kind: "new"` families.
- Gating in code, not only in the prompt:
  - a `stretch` family with a `baseFamilyId` can be **primary** only when the input matches the base family (own title or scorer) **and**, for `field: "ai"` families, the input itself mentions AI/ML work. Otherwise it may appear as an alternate labelled as a later step;
  - an `advanced` family is never primary unless the input matches its own signals strongly; at most one per map.
- Remove hard-coded coined titles from the prompt (`GENERIC_OPS_PAIR`, rule 12 list, example queries; engine-analysis §B row 20).
- Fix the two catalog counts in copy (engine-analysis §B row 21) to one number read from the catalog.

## 3. What a person sees (result page, dashboard map, email)

Each role card: posted title; a label (Same title, updated work / Adjacent move / New title); "Also posted as …"; the count line with date; job-search buttons built in code (44px targets on mobile); reach label with the barrier sentence for stretch/advanced; what counted; what is missing. Old maps render through the legacy resolver with the note "Drawn with an older title list. 'X' is shown as 'Y', the title employers post."

## 4. Résumé updater

In the map (engine-analysis §A proposal, adopted): three optional fields per translation — `postedAs`, `updatedBullet`, `expectedTool` — chosen from the closed `taskVocabulary` of the four chosen families, with these code guards (a failing field is dropped, the row survives):
1. no number or "N years" that is not in the evidence;
2. ≥ 50% content-word overlap between `updatedBullet` and `evidence + before` (export and reuse `overlapRatio`);
3. leadership/scale verbs (led, managed, owned, headed, built, automated, launched, scaled) only if the evidence has them;
4. no AI word unless the evidence has one;
5. `postedAs` and `expectedTool` match the vocabulary list after normalisation.
Also apply guards 3 and 4 to the existing `now` field, which today is unchecked.

Free public tool `/tools/resume-updater`: paste up to 12 résumé lines and (optionally) a job title; no account. Server picks up to three families with the scorer, sends only their vocabulary, runs the same guards, returns per line: what it is called now, the rewritten line with a copy button, what postings expect, and which role family it came from. Résumé text is not stored. Rate-limited with the existing anonymous pattern (record the attempt first, count after). Ends with a link to the full Career Map.

## 5. Posting counts

- Migration: `career_title_counts (title text, counted_on date, postings_30d int, source text, primary key (title, counted_on))`, `career_title_candidates (title text primary key, first_seen date, last_seen date, times_seen int, companies int, source text, status text default 'new')`. RLS on, no public policies; server reads with the service client.
- `lib/career-catalog/treg.ts`: `POST {TREG_BASE_URL or https://treg.to}/call/hirebase.jobs.search.count`, header `X-Treg-Token: $TREG_TOKEN`, body `{"job_titles":[title],"geo_locations":[{"country":"United States"}],"days_ago":30,"limit":0}` → `{ "cost": <count> }`. Limit 100 requests / 60 s: run ≤ 60 per minute, back off on 429.
- Cron `GET /api/scheduler/career-title-counts` (CRON_SECRET, registered in `vercel.json`, daily): refresh the ~70 catalog titles with the oldest `counted_on` so the whole list turns over about weekly. Idempotent upsert. Does nothing and says so when `TREG_TOKEN` is missing.
- Reader `getTitleCounts()`: latest row per title from the table, falling back per title to `counts-snapshot.json`; cached for a day. A title whose newest count is under 25 stops being offered as a headline for new maps (the family falls back to its best posted string ≥ 25, or is skipped) — code, not a manual step.
- Monthly discovery is a script (`scripts/career-catalog/discover-titles.mjs`) that writes `career_title_candidates`; nothing is auto-published.

## 6. Public pages and tools (rm- design system, listed in proxy/sitemap/robots/llms.txt)

- `/roles` — the job-title index: every family grouped by field with posted strings, counts, kind, reach, the check date, and the method. Machine-readable twin at `/roles.json`.
- `/roles/[id]` — role page: what the job is, posted-as strings with counts, job search by title with an optional location box, who moves into it, the barrier, the then → now task table, what to learn first, related families, FAQ; `Occupation` + `FAQPage` JSON-LD; link to the map.
- `/tools` — hub. `/tools/resume-updater` (§4). `/tools/job-title-translator` — type a title, get "still posted as …" or "now posted as …" with counts and links; deterministic, no model call. `/tools/job-search` — pick a role family and a place, get exact-title links for each board.
- `/roles.csv` — the same data as a download (`title, family_id, family_headline, field, kind, postings_30d, counted_on, source`), with a one-line citation and "free to reuse with a link" on `/roles`. Reporters and AI answers cite dated files (see `sources/grok-2/tool_ideas.md`, Part 4).
- On role pages and `/tools/job-search`, also give one copyable Indeed string that ORs the family's titles: `(title:"A" OR title:"B")`. LinkedIn links are quoted keyword searches and are labelled that way; do not claim a title-only LinkedIn operator.
- When a title has counts on two or more dates, role pages and `/roles` show the change since the previous count. With one date they show only the count. No trend claims before the data exists.
- Feeder pages `/careers-after/[origin]` for ten origins the catalog can support (teacher, customer service representative, administrative assistant, executive assistant, accountant, recruiter, paralegal, retail store manager, journalist/editor, project coordinator): the families that list that origin, with counts, the barrier, and the then → now vocabulary. Plain facts from the catalog; no forecasts about any job disappearing.
- `/remapped` routes re-pointed to live families; retired slugs redirect permanently; Learn-article links updated.
- Landing: hero map titles, example alternates, and the "170M new jobs" line replaced with our own dated count.

## 7. News and social

- News is keyed by the **field** of the learner's latest map primary family first, then the profile career path. Add field categories with multi-word phrase matching, drop zero-overlap stories, stop showing a made-up relevance percentage, fix the fallback copy, add field feeds (only feeds that resolve).
- Social ideas get the map's posted title, the family's task vocabulary and gaps, and the build-log grounding rules; remove unconditional "verified" claims from templates.

## 8. MCP

Public, read-only, stateless Streamable-HTTP endpoint at `/api/mcp`: `list_role_families`, `get_role_family`, `translate_job_title`, `match_background` (the deterministic scorer; text is not stored), `build_job_search_links`. Every answer carries the check date and the role page URL. Update `agents.md`, `llms.txt`, `agent-card.json`.

## Ground rules for every work package

- Work only in `/Users/miguel/Developer/aitutor-career-catalog-20261210`. No commits, pushes, stashes or history changes. No edits under `docs/planning` except a short `wp-<n>-report.md` if useful.
- Tests first for logic (vitest, `tests/unit`). Baseline: `pnpm typecheck` clean; `pnpm test` has exactly 2 known failures in `tests/unit/talent-detail-page.test.ts`.
- No new runtime dependencies without saying why in the report.
- LLM failures are hard failures with a retry, never placeholder content.
- Report back: files changed, test and typecheck output, what you could not do, and every place you deviated from this spec.
