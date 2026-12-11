# Sign-Out Sheet — Career Catalog Launch (2026-12-10)

## Shipped and live

- **Job title catalog and role pages:** 137 families with dated counts (treg/Hirebase). A 08:30 UTC cron (`/api/scheduler/career-title-counts`) re-counts up to 100 of the 471 titles per run, so each title is re-counted about every five days, not daily; the first production run is not yet confirmed. Live: `/roles`, `/roles/[id]`, `/roles.json`, `/roles.csv`, `/tools` (résumé lookup without rewrites, title translator, job search), `/careers-after/[origin]`, `/remapped` counts/redirects, field news feeds, dashboard speed fixes, Render worker redeploy, and DB cleanup.
- **MCP server and Claude/ChatGPT directory submissions:** Read-only server live at `/api/mcp` (`/mcp` docs; five tools verified), active on the MCP registry (`com.myaiskilltutor/job-titles` 1.0.0). Claude connector submitted; ChatGPT plugin v1.0.0 draft passed package, domain, MCP scan, and 75-second walkthrough video (`/video/job-titles-chatgpt-walkthrough.mp4`).
- **Output quality, share images, and cover pictures:** GPT-6 live (`gpt-6.2-sol`, `gpt-6.1-terra`, `gpt-6-luna`; `gpt-4.1-mini` fallback). Share images return real PNGs matching page titles; project pages show named outputs/uploads; PDF/DOCX exports are structured. Website Builder generates WebP cover/case-study pictures (paid learners: 4/hr, 12/day, refunds, off switch).
- **Privacy of the old title on public pages and shared career maps:** Previous role removed from public proof pages, examples, and editor. On shared `/map/[token]` pages and API, visitors without the creator's cookie see no old title, field, translation rows, or personal proof plan (general plan shown); gaps and résumé quotes stay visible.

## Submitted and waiting on others

- **Claude directory:** "Job Titles Employers Post" submitted 2026-12-10; awaiting Anthropic review.
- **ChatGPT directory:** Draft passed all portal checks; the owner reports pressing Submit for review on 2026-12-10. Not confirmed on screen (the portal page would not load afterwards); awaiting OpenAI review.

## Decisions the owner made

- "The tools are the learner's secret weapon; advertise them in general and show everything in the app, but do not let anyone else see how the sausage is made for one person."
- Real posted titles only; keep unchanged titles; catalog covers non-AI roles; résumé tool is lookup-only; result-page offer is "90-Day Career Switch."
- Keep gaps and résumé quotes visible on shared career maps.

## Open items and owner actions

- Confirm the OpenAI portal shows the plugin as in review.
- Website Builder: press Publish design or Remove for the generated cover.
- Retake the owner's Career Map on the new catalog.
- Unconfirmed/open: further model-default changes (GPT-6 live; ledger item still open), older "90-Day Access" copy (`/pricing`, billing gate, two other pages), "unlock the paid tools" sign-up wording, and project video generation.
- Known limits: memory refresh scans 60/179 profiles; daily-update cron and on-demand briefings lack overall deadlines.

## Growth review (2026-12-10, not yet acted on)

- **Stale ad creatives in `apps/web/public/ads/2026-12/`:** `career-map-c.png` promises Model Evaluator (0 US postings in the Dec 10 snapshot), AI Art Director (3) and AI Content Strategist (4); the catalog's own floor is 10. The `train-own-model-*` creatives were reported to show "$299/yr"; the live price is $99 one-time for 90 days or $49.99 a month. Whether these are running in Meta was not checked.
- **`apps/web/public/llms.txt` is stale** (says one title and two alternates from a fixed AI-era catalog, and that public profiles show skill translations).
- **Best organic bets (Ahrefs, US):** "ai trainer jobs" 8,500/mo, "jobs for former teachers" 3,900/mo, "transferable skills examples" 1,300/mo, "gtm engineer" 900/mo; pages for all four already exist and need retitling or added sections.
- **Videos proposed:** 60 to 75 s product walkthrough, 30 s plugin demo, five Model Lab lesson clips, three Foundations lesson clips, ad cut-downs.
- **Search engines (2026-12-10):** sitemap has 317 URLs, all returning 200, no personal `/map/` links. Resubmitted in Google Search Console (now 317 discovered pages, was 150) and all 317 sent to Bing and others through IndexNow (accepted). Google's per-page indexing requests hit the daily quota, so none went through; `/mcp`, `/u/demo` and the two biggest role pages are not indexed yet. Google's Pages report (Dec 6): 119 indexed, 137 not.
- **Sitemap problems found, not fixed:** `/u/demo` is missing from the sitemap; 103 learner profile and project URLs in the sitemap point their canonical at `<handle>.myaiskilltutor.app`, so Google will not index the www copies.

## Watch next

- **Scheduled:** `mast-title-count-first-run-check` (2026-12-11 08:00 CT) to confirm the first 08:30 UTC cron fills `career_title_counts` (now empty).
- **3- and 7-day checks:** No 3- or 7-day metric targets appear in these files. Watch the count refresh runs, `[ai]` latency/fallbacks, flat `agent_jobs`/`daily_update_emails` counts, image-cap usage, and directory review status.

## Where things are

- **Ledger:** `thoughts/ledgers/CONTINUITY_CLAUDE-career-catalog-real-titles.md`
- **Listing kit:** `docs/mcp/LISTING.md` (ChatGPT ZIP: `docs/mcp/job-titles-chatgpt-plugin.zip`)
- **Main commit at time of writing:** `df52734` (2026-12-10)
- **Drafted by:** Neon from the ledger and commit list; corrected against the session's final state.
