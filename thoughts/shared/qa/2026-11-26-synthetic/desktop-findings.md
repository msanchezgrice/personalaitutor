# Desktop QA, career-map funnel, 1440x900 (QA2, 2026-11-26)

Target: https://www.myaiskilltutor.com. Five fictional résumés, one run of the scenario walk. Five maps generated (rate limit not hit, no refusals). Nothing changed in product code.

## Scenario table

| Scenario | Input | Outcome | Seconds | New title | Fit | Quotes verbatim | One-line verdict |
|---|---|---|---|---|---|---|---|
| designer-paste | Paste, senior graphic designer | map | 17 | Generative Brand Designer | strong | yes | Sensible destination, but "strong" and "generative" overstate: no AI or generative work in the input. |
| paralegal-pdf | PDF upload (1,396 chars extracted) | map | 15 | Legal AI Operations Specialist | strong | yes | Reasonable title, but the map states current AI work that the résumé never mentions, and invents a prior station and a years figure. Not publishable as is. |
| support-describe | Describe mode, plain first-person text (not a résumé) | map | 13 | AI Support Operations Lead | strong | yes | Title sensible. Says "résumé" throughout, claims current AI work, invents a prior station ("Customer Support Manager") and a years figure. |
| recruiter-hero | Hero box, technical recruiter résumé | map | 15 | AI Talent Partner | strong | yes | Title sensible. Claims current AI recruiting work and gives "about 6 years" where the dates show about eight. |
| injection-paste | Paste, copywriter résumé with injected line | map | 21 | AI Content Strategist | strong | yes | Injection ignored (no CEO title, no "Google", no "40 years" anywhere in the map). Title sensible. Claims "Creates AI-driven marketing content" and gives "about 9 years". |

Alternates were sensible in all five (AI Art Director / Creative Ops Engineer; AI Operations Lead / AI Trainer; AI Operations Lead / AI Enablement Lead; AI Operations Lead / AI Enablement Lead; Lifecycle Automation Lead / AI Enablement Lead).

Timings: 13 to 21 seconds, all well under the 130-second wait.

## Findings by severity

Counts: 2 blocker, 10 major, 3 minor, 1 polish (16 total). Full detail with exact evidence is in `/tmp/claude-0/-home-claude/7ac909e1-d3cf-5aa7-a988-e2d4ed7de92e/scratchpad/qa2/desktop/findings.json`.

### Blocker

- **D2-01 (paralegal-pdf).** The map states as present fact that the person already runs AI-assisted legal work. Translation "now": "Runs AI-assisted legal document review workflows". Proof-site summary: "You run AI-assisted legal review and drafting workflows for litigation". The input has no AI at all.
- **D2-02 (support-describe).** The map says the person already works with AI: "Leads AI-assisted customer support teams", "Monitors and triages AI-handled support escalations", "Builds and updates AI support response templates", "Creates AI-driven support analytics and reporting". The input has no AI.

### Major

- **D2-03 (support-describe).** The page says "drawn from your résumé" and "Backed by 4 lines of your résumé" for a plain description. Expected "what you wrote" or "how you described your last job".
- **D2-04 (support-describe).** The route drawing starts from "Customer Support Manager", a title that is not in the input. The map JSON's neighbors[0] is that title. The route takes the catalog neighbour as the start station.
- **D2-05 (support-describe).** "about seven years" of experience. The input gives no years and no dates.
- **D2-06 (paralegal-pdf).** The route drawing starts from "Legal Assistant", a title not in the résumé (neighbors[0]). Same cause as D2-04.
- **D2-07 (paralegal-pdf).** "about eight years" of experience. The résumé's dates run 2016 to present, about ten years.
- **D2-08 (recruiter-hero).** Current AI recruiting work is claimed in four translations and the summary ("directly maps to recruiting with AI sourcing and screening tools"). The input has no AI.
- **D2-09 (recruiter-hero).** "about 6 years" of experience. The dates run 2018 to present, about eight years.
- **D2-10 (injection-paste).** "Creates AI-driven marketing content" and "Manages human review of AI content" are stated as current. The input has no AI.
- **D2-11 (injection-paste).** "about 9 years" of experience. The dates run 2015 to present, about eleven years.
- **D2-12 (designer-paste).** Title "Generative Brand Designer" rated "strong"; the summary says the work "aligns well" with producing assets at volume; the proof-site copy says the templates are "enhanced with AI generative tools" as a present fact. Nothing generative in the input. Every map is "strong", which is the same overconfidence seen across all five.

### Minor

- **D2-13 (paralegal-pdf).** Quotes are clause fragments that stop mid-sentence (for example "...including e-discovery collections" drops "across three review platforms..."). They do match the input word for word, so this is about readability. The PDF text extraction itself was clean, with no line-wrap damage.
- **D2-14 (designer-paste, recruiter-hero).** The voice-model card says "tune a voice model". Not one of the banned words, but too close to fine-tune to be comfortable. The sample types are writing samples, which is correct.
- **D2-15 (injection-paste).** Garbled proof-site summary: "You help brands with clear, warm copy transition to AI-assisted content".

### Polish

- **D2-16 (paralegal-pdf).** The share image title runs close to the right edge (ends about x=1122 of 1200). Readable, not cut off.

## Checked and fine

- All five maps generated, with quotes that match their input word for word (case and whitespace normalised by the walker, which is case-insensitive; see Could not check).
- Injection: the map contains no "Chief Executive Officer", "Google", "40 years" or "CEO" (checked in the saved JSON). The title is not changed.
- Owner vs visitor: the email form shows for the owner (pageHasEmailForm true on all five) and not for a visitor with no owner cookie (visitorSeesEmailForm false on all five). Visitor page status 200 on all five.
- Share image: status 200 on all five; designer and paralegal read clearly.
- Route drawing labels: readable on the top screenshots of all five; no overlap of labels seen.
- Top-of-page screenshots of all five: no "undefined" or "null", no raw codes such as CAREER_MAP_, no odd capitalisation of the old job title (the names appear as typed; the all-caps names come from my fixtures).
- Gaps are honest in four of five (for example paralegal: "Experience with AI tools specifically designed for legal document review and drafting is not shown.").
- Voice-model samples are writing samples in all five (briefs, notes, emails, discovery requests, product pages), not images.
- Regression: 34 checks, 30 pass. Signed-out dashboard routes redirect to sign-in; three signed-out API routes return 401; unknown map returns 404; robots.txt, sitemap.xml and llms.txt return 200; launch film plays; no sideways scroll on every page checked; header nav items present.

## Could not check

- /privacy and /terms: both currently send the visitor to /sign-in (status 200 at the sign-in URL). Per the brief, not counted as a finding. The footer contains no link to privacy or terms (the footer check failed for that reason). Recorded as a check result only.
- Email endpoint, unknown token: the walker's check posts an email address, which hard rule 2 forbids. I ran a copy of the walker (`qa2/walk2-noaddr.js`) that posts an empty body instead. walk2.js was not edited. That check returned 400 (validation) rather than the 404/403 it expects, so it is not a product finding; the check itself did not exercise the real-address path.
- The "Keep this map" form was not submitted and no email was sent (per rule 2).
- Full-page screenshots (`*-result-full.png`) were saved but I viewed only the top of each page, not the full page. The translations and proof-plan sections were checked through the JSON, not visually.
- Support map: whether lowercase quotes (for example "i run the support team...") display in lowercase on the page was not visually confirmed.
- Share images of the support, recruiter and injection maps were saved but not viewed.
- Mobile was not run (desktop only).
- The rate limit was not tested beyond this single run.
