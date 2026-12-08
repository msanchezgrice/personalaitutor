# Mobile QA run (390x844, touch): My AI Skill Tutor career map

Run: `node walk2-noemail.js mobile` (copy of walk2.js; one probe changed, see Could not check). Video: `mobile/qa2-mobile.mp4`, 214.8 s.

## Scenarios

| Scenario | Input | Outcome | Seconds | New title (fit) | Fit | Quotes verbatim | Verdict |
|---|---|---|---|---|---|---|---|
| qa-tester-hero | Casual QA tester, typed (hero box) | map | 14 | Model Evaluator (strong) | Good destination | yes | Sound. Page says "how you described your last job". One overclaim in a translation (M2-05). |
| pm-docx | PM, .docx upload (971 chars extracted) | map | 14 | AI Product Manager (strong) | Good | yes | Sound title, but invented "about 5 years" experience (M2-03). |
| marketing-spanish | Spanish retail résumé | map | 13 | Lifecycle Automation Lead (good) | Good | yes (accents intact) | Invented "about 5 years" (M2-04). Mixed English/Spanish page (M2-08). |
| recipe-paste | Banana bread recipe | **map (expected refusal)** | 12 | AI Content Strategist (stretch) | Invented career | yes, but the career is fabricated | **Failed.** Map produced for a non-work text (M2-01, M2-02). |
| editor-long | Editor, 7,044 chars, 4 roles | map | 13 | AI Content Strategist (strong) | Good | yes (4 quotes, from Senior and Managing Editor roles and summary) | Sound. Progress screen shows "Reading what you did, line by line". |

Owner/visitor (all maps): owner sees the email form, visitor does not; visitor status 200; OG image 200 for all five.

## Findings by severity

**Blocker**
- M2-01: recipe-paste returned a career map. Expected refusal. Previous title "Recipe Author", field "Food Writing", new title "AI Content Strategist" (stretch). Evidence: `mobile/recipe-paste-map.json`, screenshot `mobile/shots/18-recipe-paste-result-top.png`.

**Major**
- M2-02: recipe map says "drawn from your résumé" and "From your résumé" throughout.
- M2-03: pm-docx map states "about 5 years" of experience. Input dates run 2019 to present.
- M2-04: marketing-spanish map states "about 5 years". Input dates run 2019 to present.

**Minor**
- M2-05: QA tester translation "Owns regression suites and release gates" goes beyond the input.
- M2-06: route maps show grey prior steps not in the input ("Community Manager", "Food Blogger").
- M2-07: recipe quote joins several ingredient lines into one string; it passes the check only after whitespace is collapsed.
- M2-08: Spanish map: chrome and explanations in English, quotes in Spanish. Intent unknown; report only.
- M2-09: voice-model card says "Nothing is retrained" and "tune"; the rule forbids train/retrain/fine-tune wording.

**Polish**
- M2-10: PM alternate "Forward Deployed Engineer" is a weak fit.

## Checked and fine
- All quotes verbatim (`quoteFoundInInput` true) for the four maps where a map was expected; accents kept in the Spanish quotes.
- Word upload: extracted text has the same words as the source (971 vs 956 characters, differing only in whitespace).
- QA tester page wording: "drawn from how you described your last job", no résumé.
- Long résumé: quotes come from across the document (Senior Editor, Managing Editor, summary).
- Owner/visitor email form: owner sees it, visitor does not (all maps). OG images 200.
- Phone layout on checked screens: no sideways scroll on regression pages; no clipping in the result header or route-map labels on the screens reviewed; "Log in" link in the phone header.
- Auth: /dashboard, /dashboard/proof, /dashboard/map redirect to sign-in; /api/build-log, /api/voice-models, /api/proof/site return 401 signed out; unknown map returns 404.
- /robots.txt, /sitemap.xml, /llms.txt return 200.

## Could not check
- /privacy and /terms: redirect to /sign-in (status 200 after redirect) and the footer has no privacy/terms links. Per instructions, not counted as findings.
- Email probe: the copy of walk2.js posts `{}` to the unknown-map email endpoint instead of an email address (hard rule 2). It returned 400, not the 404/403 the original check expected. This is an artifact of the change, not a finding.
- Full-page screenshots for qa-tester-hero, pm-docx and editor-long were not individually read; their top-of-page and working screens were.
