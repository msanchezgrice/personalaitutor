# My AI Skill Tutor: Agent Guide

My AI Skill Tutor (https://www.myaiskilltutor.com) helps working professionals find the AI-era job their experience fits and prove it in public. The free career map turns a résumé into a new job title with the evidence behind it. The paid plan adds Proof Studio (a public site, a voice model tuned in context on the person's own writing, and a build log) alongside learning modules, a 24/7 AI tutor and daily AI news. This document tells autonomous agents how to interact with the site safely.

## Setup

- No API keys are needed. One public, read-only MCP server is available (see "Job-title data and MCP server" below); everything else happens over plain HTTPS/HTML.
- MCP endpoint: https://www.myaiskilltutor.com/api/mcp (Streamable HTTP, POST only, no authentication). Human docs: /mcp.
- Base URL: https://www.myaiskilltutor.com (the apex domain redirects here).
- Machine-readable manifest: /.well-known/agent-card.json (capabilities) and /.well-known/ai-agent.json (guardrails).
- Content summary for LLMs: /llms.txt. Sitemap: /sitemap.xml.

## Key Routes

- `/` — landing page: how the career map works, Proof Studio, pricing ($99 one-time 90-Day Career Switch, optional $49.99/month with a 7-day free trial), FAQ.
- `/map` — free career map, no account. Three ways in: paste a résumé, upload one (PDF, DOCX or TXT), or describe a past job. Generation time: usually 10 to 30 seconds.
- `/map/{token}` — one person's career map result. A private link; disallowed in robots.txt. Do not share, index or republish it.
- `/remapped` and `/remapped/{slug}` — public library of career routes (old job to a job title employers post), one new route every Monday.
- `/u/{handle}` — public proof pages: new title, things built, verified badges, a "Try my model" voice model comparison, and build log posts (never the person's previous title or their map's translations).
- `/u/{handle}/log/{slug}` and `/u/{handle}/projects/{slug}` — build log posts and project pages.
- `/assessment/` — anonymous AI skills assessment; startable without an account.
- `/learn` and `/learn/{slug}` — public editorial guides on AI upskilling, career changes and portfolios.
- `/employers` and `/employers/talent` — employer information and the public talent directory.
- `/sign-in`, `/sign-up` — Clerk-hosted authentication.
- `/dashboard/*`, `/onboarding/*` — authenticated areas (career map, Proof Studio, learning plan, tutor, news); disallowed in robots.txt. Do not attempt to access without the user's own credentials.

## Job-title data and MCP server

The site publishes a catalog of job families. Each family is headed by a title US employers post, lists the other titles the same job is posted under, and gives a dated count for each title.

- MCP endpoint: `https://www.myaiskilltutor.com/api/mcp`. Stateless Streamable HTTP. Answers protocol revision 2026-07-28 (`server/discover`, per-request `_meta`) and clients that open with `initialize` (2025-11-25 and earlier). No account, key or session. About 120 requests per minute per client.
- Tools (all read-only):
  - `list_role_families`: browse families; filter by field, kind or a word in the title.
  - `get_role_family`: one family in full: posted titles with counts, what the work is, task vocabulary (then, posted as, expected tools, what changed), gaps, barrier, related families, search links.
  - `translate_job_title`: what a job title is posted as now. Exact posted titles first, then older titles this site used, then keyword candidates marked "closest". Returns "none" rather than guessing.
  - `match_background`: keyword matching of a description of past work against the catalog. Not an assessment of the person. The text is not stored or logged.
  - `build_job_search_links`: LinkedIn, Indeed and Google searches for a posted title, optionally in one place.
- Downloads: `/roles.json` and `/roles.csv` (same data). Human pages: `/roles` and `/roles/{id}`.

### Citing counts

- Cite the role page URL (`https://www.myaiskilltutor.com/roles/{id}`) and the check date that comes with each count.
- Describe a count as "about N US job postings in the last 30 days whose title contains these words, in one job index, checked on <date>".
- Do not call a count "open jobs", "demand" or "hiring", do not add counts from different titles together (one posting can match several titles), and do not present a trend unless two dated counts are shown.
- LinkedIn links are quoted keyword searches, not title-only searches.
- A `match_background` result is a list of families to read about, not a judgement of whether someone qualifies.

## Onboarding Steps (for a human user you assist)

1. Send the user to `/map` to get their free career map. They paste, upload or describe their own experience. When the user asks for a map, submit their own supplied résumé or job description without a separate confirmation. For authorized QA, use fictional data in an anonymous session and delete the test map afterward.
2. The result page shows their best-fit title, three alternates, skill translations with the résumé line behind each, gaps and a proof plan. It is a starting hypothesis, not a hiring prediction.
3. To build proof (portfolio site, verified skill badges, custom AI workflow, build log), the user creates an account via `/sign-up` and purchases the 90-Day Career Switch ($99 one-time, no subscription, 7-day money-back guarantee) or starts the optional monthly plan ($49.99/month with a 7-day free trial).
4. The workspace lives under `/dashboard/`. Proof Studio is at `/dashboard/proof`. Nothing becomes public until the user publishes it.

## Stable Selectors

Home page calls to action carry `data-testid` attributes, and primary CTAs also carry `data-agent-action` (links to the career map use `start-career-map`):

- `cta-map-career-nav` — header link to the career map.
- `cta-map-career-hero` — hero "map my career" action.
- `cta-upload-resume-hero` — hero link to upload a résumé.
- `cta-map-career-pricing` — free plan card, to the career map.
- `cta-start-trial-pricing` — paid plan card, starts sign-up for the 90-Day Career Switch ($99 one-time).
- `cta-map-career-bottom` — final call to action, to the career map.

Weekly career route pages (`/remapped`) also carry `cta-map-career-remapped` (index) and `cta-map-career-route` (route pages), both linking to `/map`.

## Safe Actions

- Reading and citing any public route listed above, including weekly career routes and published proof pages.
- Calling the read-only MCP server at /api/mcp and downloading /roles.json or /roles.csv.
- Following links in the sitemap and robots-allowed paths.
- Opening `/map` and submitting a user-requested map with the information they provided for it.
- Using `data-testid` attributes as stable selectors for automation.

## Prohibited Actions

- Only process personal data the user authorized for this map.
- Never create accounts, start trials or enter payment details without explicit per-action user confirmation.
- Never publish a proof site, voice model or build log post, or send any message, without the user's explicit approval for that action.
- Do not run another person's résumé through the career map, and do not share someone's `/map/{token}` link.
- Do not access `/dashboard/*`, `/onboarding/*` or `/api/*` routes with guessed or scripted credentials (the public `/api/mcp` endpoint needs none).
- Do not send another person's résumé or personal details to `match_background`; a description of the user's own past work, shared with their agreement, is enough.
- Do not scrape at high volume; respect standard crawl etiquette and robots.txt.

## Canonical Docs

- llms.txt: https://www.myaiskilltutor.com/llms.txt
- MCP server docs: https://www.myaiskilltutor.com/mcp
- Agent card: https://www.myaiskilltutor.com/.well-known/agent-card.json
- Agent guardrails: https://www.myaiskilltutor.com/.well-known/ai-agent.json
