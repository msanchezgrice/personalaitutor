# Career catalog research and plan — December 10, 2026

Purpose: decide which job titles the Career Map should recommend, on evidence, before any code changes. Nothing in the product was changed for this packet.

## The short version

1. **Few new AI titles are posted in volume, and most are engineering.** Three independent research passes and two data pulls agree. For non-engineers, most of the demand sits in existing job titles that now ask for AI skills.
2. **The current catalog leans the other way.** It headlines coined titles. Of 83 headline titles, 48 had zero US postings in 30 days. None of the primary sources names Model Evaluator, Knowledge Operations Lead, AI Talent Partner or Lifecycle Automation Lead.
3. **Proposed fix:** rebuild the catalog as about 30 role families. Each is headed by the title employers post most, lists the other strings employers use, and carries a posting count, a check date and an honest "can a non-engineer get this" label.
4. **The same catalog can feed search and AI-answer traffic.** Titles people search for ("AI trainer jobs", "GTM engineer", "AI governance jobs") have real volume. The phrasing "AI jobs for teachers" has almost none.

## What was done

| Input | What it is | Where |
|---|---|---|
| Ember deep research | 48-title table with sources, hyped-title list, upkeep method | `sources/ember-title-research.md` |
| Grok research | Web plus X search, last six months, title table and fading titles | `sources/grok-title-research.md` |
| Primary-source pass | A separate agent that opened the publishers' own pages and PDFs and marked what it could not open | `sources/primary-source-evidence.md` |
| Posting counts, existing catalog | 30-day US counts for all 83 titles and 250 variants | `data/existing-catalog-posting-counts.md` |
| Posting counts, candidates | 30-day US counts for 154 candidate titles from the research | `data/candidate-title-posting-counts.json` |
| LinkedIn title pull | 1,180 live postings from 657 companies across 36 AI keywords | `data/linkedin-posted-titles.json` |
| Search volume | US monthly Google searches for about 260 phrases | `data/search-volume-*.json` |
| Site QA and Ember UX audit | 12 pages, desktop and mobile | `qa-audit.md` |

Cost: $0.18 of treg balance ($13.37 left). Ember and Grok ran on their CLIs.

How far to trust each:

- **Posting counts** come from one index (Hirebase, through treg). They are a relative signal. A title at 1,300 is clearly more posted than one at 10; the absolute numbers will differ on LinkedIn or Indeed.
- **Ember and Grok** cite many secondary write-ups. Where they and the primary-source pass disagree, this report uses the primary figure.
- **The LinkedIn pull** is 40 postings per keyword I chose, so its mix reflects my keywords and not the whole market.

## What the evidence says

### New titles that exist in volume

| Title | 30-day US postings (our index) | Outside evidence | Open to non-engineers? |
|---|---:|---|---|
| AI Engineer | 3,581 | LinkedIn Jobs on the Rise #1 in 2025 and 2026 | No |
| AI Trainer (also Data Annotator, AI Tutor) | 1,356 | LinkedIn #4 as "data annotators"; Randstad +247% | Yes, mostly contract work |
| Forward Deployed Engineer | 651 | LinkedIn: third most common AI occupation in US postings | Rarely |
| Data Center Technician | 613 | LinkedIn #17; ZipRecruiter +169% | Yes, from trades and IT support |
| AI Product Manager | 373 | Named in vendor trackers, not in any primary list read | Partly: wants product experience |
| AI Consultant / AI Strategist | 211 / 48 | LinkedIn #2 in both years; median 8.2 years' prior experience | Partly |
| Go-to-Market Engineer / GTM Engineer | 182 / 106 | LinkedIn groups it with three other titles at 400,000+ postings 2023–25 (via Business Insider) | Partly: wants automation skills |
| AI Program Manager / AI Project Manager | 175 / 44 | Revelio: "AI project coordinator" is the top destination for job switchers | Yes |
| Head of AI / Director of AI | 88 / 82 | LinkedIn: VP of AI postings about six times 2023 | No |
| AI Enablement Manager, Lead, Specialist | 39 / 30 / 22 | Indeed names enablement as one of three non-tech AI clusters | Yes |
| AI Governance Manager, Lead, Analyst, Specialist | 27 / 20 / 10 / 9 | Dice (via ACM): 28 postings in 2024, 278 in 2026 | Yes, from compliance, audit, legal |

"AI Product Manager", the title that prompted this work, is real: 373 postings in 30 days and about 2,900 US searches a month.

### Existing titles carrying the AI demand

These are where most non-engineers will land. Counts are for the plain title.

| Family | Titles and 30-day postings |
|---|---|
| Implementation and customer-facing | Customer Success Manager 821 · Implementation Manager 320 · Solutions Consultant 301 · Implementation Consultant 238 · Technical Account Manager 221 · Implementation Specialist 216 |
| Pre-sales | Sales Engineer 1,097 · Solutions Engineer 866 |
| Process and systems | Business Analyst 3,059 · Business Systems Analyst 511 · Automation Specialist 277 · Business Process Analyst 105 |
| Programs | Project Manager 16,354 · Program Manager 6,521 · Technical Program Manager 1,134 · Change Manager 265 |
| Revenue and marketing operations | Marketing Operations Manager 123 · Revenue Operations Manager 117 · Marketing Engineer 94 |
| Learning and content | Technical Writer 396 · Instructional Designer 238 · Knowledge Manager 81 |
| Healthcare administration | Revenue Cycle Specialist 94 · Reimbursement Specialist 82 |
| Data | Data Analyst 1,835 · Analytics Engineer 317 |

Indeed's own numbers support this picture: 63% of US titles with AI in the name are outside tech, and AI terms appeared in 14.9% of marketing postings, 8.8% of HR postings and 6% of accounting postings at the end of 2025.

### Titles that are talked about more than posted

| Title | 30-day postings | Note |
|---|---:|---|
| Prompt Engineer | 11 | 18,100 searches a month, so worth an article, not a recommendation |
| Chief AI Officer | 9 | Survey adoption is high; open roles are few |
| AI Orchestrator | 0 | The researcher who coined the label does not expect it to become a title |
| AI Model Evaluator | 0 | "AI Evaluator" has 29 |
| AI Ethicist, AI Change Manager | 0 | |
| GEO Specialist / AEO Specialist | 5 / 12 | Showing up as duties inside SEO jobs |
| Conversation Designer | 2 | |

### Exact wording decides whether a link works

- "Healthcare Reimbursement Specialist" (LinkedIn's label): 1 posting. "Reimbursement Specialist": 82.
- "Artificial Intelligence Consultant": 4. "AI Consultant": 211.
- "Data Annotator": 38. "AI Trainer": 1,356.

So each catalog entry needs the strings employers type, checked against data, and the app should build search links from those strings.

### Where the sources disagree

- **AI Trainer growth:** Ember reported +281% from a trade-press summary. Randstad's own release says +247%. Use +247%.
- **Indeed's AI share of postings:** 7.2% in September 2026 is from Indeed directly. 7.8% for mid-November appears only in secondary coverage.
- **World Economic Forum:** the site's "170M new jobs by 2030" line matches the 2025 report as widely quoted. Grok cites a newer edition dated December 2, 2026. No WEF page could be opened in this research, so neither figure is verified here.
- **Forward Deployed Engineer volume:** 358, 651 and several thousand, depending on the crawler. All agree on steep growth.

## Proposed catalog

### Rules

1. **Headline title must be one employers post.** At least 100 postings in 30 days in our index. A genuinely new title may enter with at least 25 if a primary source names it.
2. **Every entry lists "also posted as" strings**, each with its own count. Strings under 10 are dropped.
3. **Every entry says whether it is a new title or an existing one reshaped by AI.**
4. **Every entry carries a reachability label** — yes, partly, or no — with the usual barrier stated (years in a prior title, code, a licence).
5. **Watchlist:** titles between 10 and 99, or with buzz but thin postings. Shown nowhere as a recommendation. Reviewed each quarter.
6. **Retired titles stay in the data with a date**, so old shared maps and published pages can redirect.

### Draft families

Counts are the headline title's 30-day postings. This is a draft for your decision, not a final list.

**Group A — new AI titles open to non-engineers**

| # | Headline | Also posted as | Count | Typical feeders |
|---|---|---|---:|---|
| 1 | AI Trainer | Data Annotator, AI Data Trainer, AI Tutor, AI Evaluator | 1,356 | Writers, teachers, subject experts |
| 2 | AI Program Manager | AI Project Manager, AI Transformation Manager | 175 | Project and program managers |
| 3 | AI Enablement Manager | AI Enablement Lead, AI Enablement Specialist, AI Adoption Lead | 39 | L&D, operations, sales enablement |
| 4 | AI Governance Manager | AI Governance Lead, AI Governance Analyst, AI Risk Manager, AI Compliance Manager | 27 | Compliance, audit, legal, risk |
| 5 | AI Analyst | AI Business Analyst, AI Data Analyst | 356 | Business, data, financial analysts |
| 6 | AI Specialist | AI Operations Manager, AI Operations Specialist | 432 | Operations generalists |

Entries 3 and 4 use the new-title exception. Their families total roughly 100 and 90 postings across variants.

**Group B — new AI titles that are a stretch (label "partly")**

| # | Headline | Also posted as | Count | Barrier |
|---|---|---|---:|---|
| 7 | AI Product Manager | Product Manager, AI; AI Product Owner | 373 | Prior product role |
| 8 | AI Consultant | AI Strategist, AI Advisor | 211 | About eight years' experience |
| 9 | Go-to-Market Engineer | GTM Engineer, Growth Engineer, Marketing Engineer | 182 | Automation, SQL or scripting |
| 10 | AI Solutions Engineer | Solutions Engineer, Sales Engineer, Solutions Consultant | 98 | Technical demos |
| 11 | AI Automation Engineer | Automation Specialist, AI Automation Specialist | 113 | Building workflows that run |

**Group C — existing titles reshaped by AI (the bulk of real matches)**

| # | Headline | Also posted as | Count |
|---|---|---|---:|
| 12 | Customer Success Manager | Technical Account Manager, AI Customer Success Manager | 821 |
| 13 | Implementation Specialist | Implementation Consultant, Implementation Manager | 216 |
| 14 | Business Systems Analyst | Business Process Analyst, Business Analyst | 511 |
| 15 | Revenue Operations Manager | Sales Operations Analyst | 117 |
| 16 | Marketing Operations Manager | Marketing Automation Specialist, Marketing Operations Specialist | 123 |
| 17 | Instructional Designer | Learning and Development Specialist, AI Instructor | 238 |
| 18 | Technical Writer | Knowledge Manager, Content Engineer | 396 |
| 19 | Revenue Cycle Specialist | Reimbursement Specialist | 94 |
| 20 | Change Manager | — | 265 |
| 21 | Technical Program Manager | Program Manager | 1,134 |
| 22 | Legal Operations Specialist | Legal Engineer, eDiscovery Analyst | 37 |
| 23 | Data Center Technician | Commissioning Manager | 613 |
| 24–30 | The best-posted roles from the existing 50 "broad" entries, by field: finance, HR, supply chain, public sector, customer support, creative, data | (34 of the 50 already have a variant above 100) | |

Entry 22 is under the threshold and stays only if legal is a field you want covered.

**Group D — shown as "where this can lead", never as a top match**

AI Engineer (3,581) · Forward Deployed Engineer (651) · Head of AI / Director of AI (88 / 82)

**Watchlist**

Context Engineer (4,400 searches a month; named postings at four employers) · Deployment Strategist · Content Engineer (38) · GEO / AEO Specialist · AI Governance Engineer · AI Forensic Analyst

**Retire as headlines**

Model Evaluator · Knowledge Operations Lead · AI Talent Partner · AI Community Lead · Generative Brand Designer · Creative Ops Engineer · Revenue Operations Automation Lead · AI Environment Designer · Annotation Program Lead · AI Policy and Safety Analyst · AI Technical Artist · AI Narrative Designer · Lifecycle Automation Lead

Each maps onto a family above (Model Evaluator and Annotation Program Lead to AI Trainer; AI Policy and Safety Analyst to AI Governance; Lifecycle Automation Lead to Marketing Operations).

Production data shows what retiring them changes: the three titles the live product shows most often are AI Operations Lead (21 postings), AI Enablement Lead (30) and Lifecycle Automation Lead (2).

### Knock-on effects to plan for

- 17 published "remapped" pages have coined destinations in their addresses (for example `qa-tester-to-model-evaluator`). They need new destinations and redirects.
- 72 stored maps reference old title IDs. They should keep rendering.
- The matching step today pre-scores only the 50 broad roles and lets the model write search strings. Both change under this plan.

## Search and AI-answer foundation

The site has very little search authority today (Ahrefs rating 3.3 in the October review). That argues for low-difficulty phrases and for publishing numbers nobody else has.

### What people search for

US monthly searches. KD is the provider's difficulty score. The two providers do not agree exactly, so read these as sizes, not counts.

| Phrase | Searches | KD |
|---|---:|---:|
| ai trainer jobs | 9,900 | 29 |
| ai consultant | 8,100 | 30 |
| ai governance | 6,600 | 31 |
| gtm engineer | 4,400 | — |
| what is a data annotator | 4,400 | 7 |
| jobs for former teachers | 4,400 | 31 |
| ai proof jobs | 4,400 | 26 |
| forward deployed engineer jobs | 3,600 | — |
| ai product manager | 2,900 | 16 |
| will ai replace accountants | 2,400 | 5 |
| ai governance jobs | 1,900 | 17 |
| ai product manager jobs | 1,600 | 10 |
| entry level ai jobs | 1,600 | 9 |
| ai strategist | 1,600 | 17 |
| career change at 50 | 1,600 | 13 |
| ai enablement | 1,000 | 7 |
| ai sales jobs | 1,000 | 7 |
| alternative careers for teachers | 1,000 | 29 |
| deployment strategist | 590 | 2 |

Phrases with almost no volume: "non technical ai jobs" 40 · "ai jobs without coding" 20 · "ai jobs for teachers" 50 · "ai jobs for lawyers" 40 · "career mapper" 110.

### Page types the catalog can generate

1. **Role pages**, one per family: what the job is, the strings employers post, this month's count with its check date, who moves into it, the honest barrier, a first project. Targets "‹title› jobs", "what is a ‹title›", "how to become a ‹title›".
2. **A monthly "AI job title index" page**: every title, its count, the change since last month, what was added or retired, and the method. This is the page other writers and AI assistants can cite, because it has dated numbers of our own.
3. **"Will AI replace ‹profession›" and "alternative careers for ‹profession›" pages**, one per feeder field, each ending in the role families that field maps to.
4. **The existing "from X to Y" remapped pages**, regenerated onto real destination titles.

For AI answers specifically: state the number and date in the first sentence, keep one fact per sentence, publish the method, and mark up role pages with the standard Occupation schema.

## A public career-mapper MCP server

A small read-only server that AI assistants can call. You already run this pattern for the privacy product.

| Tool | Returns |
|---|---|
| `list_roles` | The catalog: families, headline titles, reachability |
| `get_role` | One family: posted-as strings, counts, check date, barrier, sources |
| `map_background` | Ranked families for a short description of someone's work, with the reason for each |
| `get_search_links` | Job-board links built from the exact posted strings, with optional location |
| `get_title_trend` | Monthly counts for one title |

Design points:

- `map_background` can use the existing keyword scorer, so each call costs nothing and no résumé text needs storing.
- Every answer carries the check date and a link back to the role page.
- It depends on the catalog and the count ingestion existing first.

## What I'd build, in order

| # | Item | Why now |
|---|---|---|
| 1 | Fix the ten confirmed QA problems | Small, independent of the catalog; includes the "4 lines / 3 quotes" mismatch and the mobile layout faults |
| 2 | Rebuild the catalog as families under the rules above | Everything else reads from it |
| 3 | Show real titles on every card: headline, "also posted as", count, check date; build links in code from the exact strings | The complaint that started this |
| 4 | Weekly count job (about 350 strings) and a monthly discovery pull for new strings, stored in Supabase | Keeps 2 and 3 true; the discovery pull cost $0.05 this time |
| 5 | Change matching: score the whole catalog, let the model choose only from it, stop it writing search strings, add the reachability label | Stops coined titles at the source |
| 6 | Redirect the 17 remapped pages and keep old maps rendering | Needed once titles are retired |
| 7 | Role pages and the monthly index page | First search and AI-answer surface |
| 8 | "Will AI replace" and "alternative careers" pages | Lowest-difficulty search demand found |
| 9 | Public MCP career mapper | Cheap once 2 and 4 exist |
| 10 | Replace the "170M new jobs" line with our own dated counts and a checked citation | The current figure could not be verified here |

LinkedIn publishes its 2027 Jobs on the Rise list in early January. The catalog should be re-checked against it then.

## Decisions needed from you

1. **Reshaped existing titles as top matches.** The evidence says an accounts-payable supervisor's best real target is something like "Business Systems Analyst" with AI skills. That is honest and less exciting than "AP/AR Process Automation Specialist". Are you comfortable with the product recommending it?
2. **Stretch titles.** Show AI Product Manager, AI Consultant and GTM Engineer with a plain barrier label, or hold them back unless the résumé already shows the prior role?
3. **Non-AI growth roles.** Include Data Center Technician and Revenue Cycle Specialist? They are measured growth and reachable; they are not AI jobs.
4. **Production data source.** This research used your team treg balance. The weekly job needs its own key for this product.
