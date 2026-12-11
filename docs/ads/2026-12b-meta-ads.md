# Meta ads 2026-12b: upload sheet

Campaign `career_map_2026_12`. Nine ads, each with a feed image (1080x1350) and a story image (1080x1920).

The images are drawn from code (`apps/web/lib/ad-creatives-2026-12b.tsx`). They are served at `/api/og/ad/<id>?format=feed|story` and exported to `apps/web/public/ads/2026-12b/<id>-feed.png` / `<id>-story.png` with `pnpm ads:export-2026-12b` (needs network for Google Fonts).

Counts and their check dates are read from `packages/shared/src/career-catalog/counts-snapshot.json` (or the newer live overlay) when an image renders. If a title falls under its floor, the route returns 404 and the export stops. When the counts change, re-export the images and re-upload them, because Meta keeps a copy of each image.

## URL parameters (same for every ad)

Put these in the ad's **URL parameters** field, not in the link:

```
utm_source=facebook&utm_medium=paid_social&utm_campaign=career_map_2026_12&utm_content=<ad id>&utm_id={{campaign.id}}&utm_term={{adset.id}}&ad_id={{ad.id}}
```

The `/lp/*` pages pass every one of these keys to their CTA. `utm_id` and `ad_id` are stored with the rest of the attribution.

## Ads

### 1. map-route-store-ops: ready
- Files: `map-route-store-ops-feed.png`, `map-route-store-ops-story.png`
- Primary text: Ran a store? See the job titles your experience fits, as employers post them, with dated US posting counts. Free.
- Headline: See the titles employers post
- Description: Free Career Map. No account.
- CTA button: Learn more
- Destination: `https://www.myaiskilltutor.com/lp/map-store-ops` (+ URL parameters, `utm_content=map-route-store-ops`)

### 2. map-route-csr-csm: ready
- Files: `map-route-csr-csm-feed.png`, `map-route-csr-csm-story.png`
- Primary text: Years on the phones with customers? See the job titles employers post for that work, with dated US posting counts. Free.
- Headline: Your work has a posted title
- Description: Free. No account needed.
- CTA button: Learn more
- Destination: `https://www.myaiskilltutor.com/lp/map-customer-success` (`utm_content=map-route-csr-csm`)

### 3. count-ops-manager: ready
- Files: `count-ops-manager-feed.png`, `count-ops-manager-story.png`
- Primary text: Operations Manager: about 8,290 US postings in the last 30 days (Dec 10). Does your résumé fit it? Find out free.
  (The count and date must match the image. Take both from `fillAdLandingCopy` / the snapshot on the day you upload.)
- Headline: Is this your next job title?
- Description: Free Career Map
- CTA button: Learn more
- Destination: `https://www.myaiskilltutor.com/lp/count-operations-manager` (`utm_content=count-ops-manager`)

### 4. privacy-title-stays-yours: ready (the old-title fixes for public pages and the employer talent pages are live as of 2026-12-10)
- Files: `privacy-title-stays-yours-feed.png`, `privacy-title-stays-yours-story.png`
- Primary text: Your public page shows your new title. How you got there stays private. Map your résumé free, then build the proof.
- Headline: Show the title. Keep the backstory.
- Description: Free Career Map to start
- CTA button: Learn more
- Destination: `https://www.myaiskilltutor.com/lp/title-stays-yours` (`utm_content=privacy-title-stays-yours`)
- Why hold: the claim is true only once commit "Never show profile.headline…" is deployed. Before that, some legacy public pages show the person's current job title.

### 5. offer-career-switch-99: ready
- Files: `offer-career-switch-99-feed.png`, `offer-career-switch-99-story.png`
- Primary text: $99 once for 90 days: your own site, a live proof tool, checkable skill badges and an AI tutor. No subscription.
- Headline: 90-Day Career Switch: $99 once
- Description: 7-day money-back guarantee
- CTA button: Sign up
- Destination: `https://www.myaiskilltutor.com/lp/career-switch-99` (`utm_content=offer-career-switch-99`)
- Audience: warm audiences (map completers, site visitors in the last 30 days).

### 6. voice-model-try-my-model: ready
- Files: `voice-model-try-my-model-feed.png`, `voice-model-try-my-model-story.png`
- Primary text: Give a model 5 to 40 samples of your writing. It learns your voice, and visitors to your page can compare it with the base.
- Headline: A model that writes like you
- Description: In the $99 pass
- CTA button: Learn more
- Destination: `https://www.myaiskilltutor.com/lp/voice-model` (`utm_content=voice-model-try-my-model`)
- The voice model is tuned in context, not fine-tuned. Never say "fine-tuned" or "trained" in this ad.

### 7. model-lab-side-by-side: ready
- Files: `model-lab-side-by-side-feed.png`, `model-lab-side-by-side-story.png`
- Primary text: Train a small AI model on your own writing, test it against the base, and walk an interviewer through it. No code.
- Headline: Train a model on your own writing
- Description: Included in the $99 pass
- CTA button: Learn more
- Destination: `https://www.myaiskilltutor.com/lp/base-vs-your-model` (`utm_content=model-lab-side-by-side`)
- Model Lab models stay in the learner's account. Never say that visitors can try this model.

### 8. teacher-careers-after: ready (the page records its page view and CTA click as of 2026-12-10)
- Files: `teacher-careers-after-feed.png`, `teacher-careers-after-story.png`
- Primary text: Teachers: see the jobs that list teacher as a background in our job-title catalog, each with its US posting count and job searches. Free.
- Headline: Jobs that list teacher as a background
- Changed 2026-12-11: the image headline was "Jobs teachers often move into", which reads as measured career moves; the catalog only lists teacher as a background (editorial). Re-exported; the CSR to CSM footnote also now names the listing instead of "a common route".
- Changed 2026-12-11 (second pass): the card line now reads "Each title lists teacher as a background in our catalog." (was "as a common background"). Catalog backgrounds are an editorial list, so nothing says "common". Re-exported.
- Description: Free. No account needed.
- CTA button: Learn more
- Destination: `https://www.myaiskilltutor.com/careers-after/teacher` (`utm_content=teacher-careers-after`). This is the public, indexable page, not an `/lp` page.

### 9. ask-your-ai-connector: hold until a directory listing is approved
- Files: `ask-your-ai-connector-feed.png`, `ask-your-ai-connector-story.png`
- Primary text (draft): Ask Claude or ChatGPT what your job is called now. Our free connector answers with titles employers post and dated counts.
  Name only the directory that approves the listing. Until then, nothing in this ad names one.
- Headline: Ask your AI what your job is called
- Description: Free, read-only connector
- CTA button: Learn more
- Destination: `https://www.myaiskilltutor.com/lp/ask-your-ai` (`utm_content=ask-your-ai-connector`). The page's CTA goes to `/mcp`.

### 10. feature-tour-video: ready once the owner has listened to it
- Files: `https://www.myaiskilltutor.com/video/feature-tour-9x16.mp4` (31 s, vertical) for Stories and Reels placements; `https://www.myaiskilltutor.com/video/feature-tour-16x9.mp4` (97 s, wide) for Facebook feed, video feeds and in-stream. Thumbnail: `https://www.myaiskilltutor.com/video/feature-tour-poster.jpg`. Both have burned-in captions, a voiceover and music, so they work with sound off.
- Primary text: What do employers call your job now? Paste your résumé and see the job titles employers post for your kind of work, with dated US posting counts. Free, no account.
- Headline: See the titles employers post
- Description: Free Career Map. No account.
- CTA button: Learn more
- Destination: `https://www.myaiskilltutor.com/map` (`utm_content=feature-tour-video`). The film's closing line sends people to `/map`, so the ad lands there. A direct `/map` landing records the same ad values as an `/lp` page.
- Placement: ads only. The film is not on any page of the site.
- Sound: stock narrator and an instrumental bed, both generated through the owner's Higgsfield plan. Higgsfield's Terms of Use (section 4.4, read 2026-12-10) do not restrict commercial use of outputs and ask for no credit. Where a law or the ad platform requires it, the ad must be marked as AI-generated. The voice and music come from ElevenLabs models; ElevenLabs' own terms were not read.
- The film says "137 job families" and "471 posted titles". If the catalog changes, re-render the captions and re-record those two lines (`thoughts/shared/video/2026-12-10-feature-tour/`).

## Images re-exported 2026-12-11 (upload these, replacing any earlier copy)
"Common background" is gone from every image: the backgrounds are an editorial catalog list, not measured from postings.
- `map-route-store-ops-feed.png`, `map-route-store-ops-story.png`: footnote now "Operations Manager lists Store Manager as a background in our job-title catalog. Your map reads your own résumé."
- `map-route-csr-csm-feed.png`, `map-route-csr-csm-story.png`: footnote now "Customer Success Manager lists Customer Service Representative as a background in our job-title catalog. Your map reads your own résumé."
- `teacher-careers-after-feed.png`, `teacher-careers-after-story.png`: card line now "Each title lists teacher as a background in our catalog."

## Round 1 test (not live)

Preview page: `docs/ads/2026-12b-round1-test.html`. All campaigns are off and the test stays paused for now. Cold audience, one ad set, two ads, both optimising for the pixel Lead event (a finished free Career Map). URL parameters for both: the block above, with `utm_content` set to the ad id below.

Question: does the store-manager ad with its matched landing page beat the control on the home page? The picture and the page change together, so a win for the challenger does not say which of the two did it.

Budget (set by the owner): $25 a day in total, shared by every ad that is live (not $25 per ad), and $100 for the whole campaign over 4 days. In Ads Manager this is one campaign budget of $100 of new spend with a 4-day schedule; Meta spreads it across the live ads and may spend a little more or less than $25 on a given day. At $10.54 per lead (an estimate from only 6 leads) that is roughly nine leads in total, a small sample.

Read it by cost per lead per ad (Meta), plus per ad id on our side: `career_map_started` / `landing_page_viewed` and `career_map_created` / `landing_page_viewed`. Call a winner only if one ad has at least 5 leads and a clearly lower cost per lead. Otherwise treat the result as directional and decide whether to extend.

### R1-1. career-map-c-corrected (control): already created in Meta, ad id 120250457236140543 (paused campaign)
- File: `apps/web/public/ads/2026-12/career-map-c.png`
- Primary text: Old job, new title. Paste your résumé and see the job titles employers post for the work you've done, with dated US posting counts. Free, no account.
- Headline: Find your new title
- Description: Free. No account needed.
- CTA button: Learn more
- Destination: `https://www.myaiskilltutor.com/` (`utm_content=career-map-c-corrected`)
- Example rows (checked 2026-12-11 against the catalog, not against postings): QA Tester to Product Analyst (392 US postings; QA Tester is a listed background), Recruiter to AI Trainer (1,356; Recruiter is not listed), Copywriter to Content Manager (322; Copywriter is a posted-as title of Content Manager, not a listed background), Concept Artist to Graphic Designer (443; Concept Artist is not listed). No posting sample was checked, so the rows are neither confirmed nor ruled out; the image is unchanged and stays a like-for-like control. See `tests/unit/ad-route-catalog-backing.test.ts`.
- Old data, Dec 1 to 11: $63.26, 1,365 impressions, 34 link clicks, 6 leads, $10.54 per lead.

### R1-2. map-route-store-ops (challenger)
- Exactly ad 1 above (re-exported 2026-12-11; upload these): files `map-route-store-ops-feed.png` and `map-route-store-ops-story.png`, same copy, CTA Learn more.
- Destination: `https://www.myaiskilltutor.com/lp/map-store-ops` (`utm_content=map-route-store-ops`). The page's button opens `/map?from=lp&lp=map-route-store-ops&chip=ops-logistics` plus the UTM keys.

## Next round (after round 1)

Retest against the round 1 winner.

### N-1. career-map-a-corrected (retest against the winner): example route corrected 2026-12-11, re-upload the image before that round
- File: `apps/web/public/ads/2026-12/career-map-a.png`, re-rendered 2026-12-11 with the left label Growth Marketing Manager. The copy in the Meta media library is the old Marketing Manager version: replace it.
- Primary text: Your experience isn't obsolete. It's unmapped. Paste your résumé and see the job titles employers post for the work you've done, with dated US posting counts. Free, no account.
- Headline: Find your new title
- Description: Free. No account needed.
- CTA button: Learn more
- Destination: `https://www.myaiskilltutor.com/` (`utm_content=career-map-a-corrected`)
- The image's "Free, 10 to 30 seconds." is supported: 70 completed non-QA maps, Nov 26 to Dec 11 2026, median 15 s, 10th to 90th percentile 9 to 24 s, 93% in 30 s or less (completed maps only; measured 2026-12-11). The pages say "usually 10 to 30 seconds" (`CAREER_MAP_TYPICAL_TIME`).
- Old data: 1 lead from 36 impressions and $1.27.
- Check (2026-12-11): Go-to-Market Engineer has 182 US postings, last 30 days (snapshot checked 2026-12-10), above the 25 floor, and Growth Marketing Manager is one of its listed source backgrounds. Listed backgrounds are editorial (written when the catalog was built), not posting data; no posting sample has been checked for this route. The public route page moved to `/remapped/growth-marketing-manager-to-go-to-market-engineer` (the old URL redirects).

## Rules every ad follows
- Only real posted titles: shown at 10+ US postings, used as a headline only at 25+. The wording is "US postings … last 30 days" with the check date. Never "open jobs" or "demand", no summed counts, no trends.
- Every example is fictional and labelled ("Example route", "Example", "Illustrative example", "Maya is fictional").
- Price: $99 one-time for 90 days. Monthly is $49.99/mo with a 7-day trial. No annual plan (it is no longer sold), and no free trial paired with $99.
- Product name: what people buy is the "90-Day Career Switch". Proof Studio and Model Lab are tools inside it. Never use the old tier name.
