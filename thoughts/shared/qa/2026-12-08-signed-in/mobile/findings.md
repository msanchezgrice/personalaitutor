# Mobile QA findings (My AI Skill Tutor, 390x844, signed in as QA Tester unless noted)

Run: pass 1 at ~11:25 CST, pass 2 at ~11:42 CST (after desktop tester added map, site, model), pass 3 signed out at ~11:27 and recheck at ~11:44. Read-only: no buttons that create, save, publish or delete were clicked.

## Pages visited
| Pass | Page | Final URL | Horizontal overflow (px) | Errors / failing API | Verdict |
|---|---|---|---|---|---|
| 1 | /dashboard | /dashboard | 0 | none | Works; Feedback covers chips; CORS error |
| 1 | /dashboard/map | /dashboard/map | 0 | none | Empty state fits; clear |
| 1 | /dashboard/proof | /dashboard/proof | 0 | 404 resource (not identified) | Clear hub; Feedback covers step 1 text |
| 1 | /dashboard/proof/site | /dashboard/proof/site | 0 | none | Clear empty state |
| 1 | /dashboard/proof/model | /dashboard/proof/model | 0 | 404 | Form fits; Feedback near button |
| 1 | /dashboard/proof/log | /dashboard/proof/log | 0 | 404 | Clear; empty state explains next step |
| 1 | /dashboard/chat | /dashboard/chat | 0 | none | Disclaimer clipped by Feedback |
| 1 | /dashboard/projects | /dashboard/projects | 0 | none | Long page; small targets |
| 1 | /dashboard/ai-news | /dashboard/ai-news | 0 | none | Readable; Feedback covers chip |
| 1 | /dashboard/updates (Activity) | /dashboard/updates | 0 | 404 | Clean, readable |
| 1 | /dashboard/profile | /dashboard/profile | 0 | none | Shows email; raw URL field |
| 1 | /dashboard/social | /dashboard/social | 0 | 404 | Long header; low-contrast Tweet button |
| 2 | /dashboard | /dashboard | 0 | CORS only | Filled state reads well |
| 2 | /dashboard/map | /dashboard/map | 0 | none | Filled map clear; long content fits |
| 2 | /dashboard/proof | /dashboard/proof | 0 | none | Status chips clear; wording Live vs Published |
| 2 | /dashboard/proof/site | /dashboard/proof/site | 0 | none | Long fields fit; Unpublish near View page |
| 2 | /dashboard/proof/model | /dashboard/proof/model | 0 | none | Sample list clips last item; Feedback covers copy |
| 2 | /dashboard/proof/log | /dashboard/proof/log | 0 | none | Clear |
| 3 | /u/qa-tester | /u/qa-tester (200 at recheck; 404 before publish) | 0 | none | Missing gutter on Build log; stray "QA" in tagline |
| 3 | /u/maya-ortiz | /u/maya-ortiz | 0 | CORS only | Good example; email link 26px |
| 3 | /sign-in | /sign-in | 0 | CORS only | Fits; small Sign up and Clerk links |
| 3 | /sign-up?from=map | /sign-up?from=map | 0 | CORS only | Fits; Feedback edges Google button |
| 3 | /privacy | /privacy | 0 | CORS only | Fits |
| 3 | /terms | /terms | 0 | CORS only | Fits |

Navigation: hamburger "Open menu" (44px) opens 9 items: Profile, Home, Career Map, Proof Studio, Chat Tutor, Projects, AI News, Activity, Sign Out. Two taps to any section. No separate Settings page; Profile Settings is at /dashboard/profile.

## Findings by severity
- major: 3 (MP-01 Feedback button covers content; MP-02 no gutter on public page; MP-03 public copy broken and mixed identity)
- minor: 10
- polish: 2

### MP-01 (major) multiple (signed-in: /dashboard, /dashboard/proof, /dashboard/proof/model, /dashboard/chat, /dashboard/ai-news, /dashboard/profile; signed-out: /sign-up)
- What: The fixed purple "Feedback" button sits on top of content on most screens and hides text.
- Expected: Floating button does not cover readable text or controls; it sits clear of content or can be dismissed.
- Evidence: Covers "Draft your site from your career map." (Proof Studio step 1); "Consider verifying critica..." (chat disclaimer); "Relevance" chip on AI News card 2; "Use 6 support writing samples yourself..." (voice model, pass 2); "Continue with Google" edge (sign-up).
- Screenshot: shots/815947-dashboard_ai-news.png; shots/797683-dashboard_chat.png; shots/761430-dashboard_proof.png; shots/892024-signedout_sign-up_from_map.png

### MP-02 (major) /u/qa-tester (public profile, signed out)
- What: Build log section has no left/right gutter; headings and text sit flush against the left edge of the phone screen.
- Expected: 16px side gutter on all content, as in the rest of the page.
- Evidence: "Build log" heading and "Week 1 · Dec 8" start at x=0 at 390px width.
- Screenshot: shots/821847-signedout-qa-tester-recheck.png

### MP-03 (major) /u/qa-tester (public profile)
- What: Public page reads as broken copy and mixed identity: tagline has a stray "QA" fragment and the bio is about a different person.
- Expected: Tagline is one clean sentence; the bio matches the page owner name, or the page is clearly marked as an example.
- Evidence: Tagline: "...repeatable systems. QA Previously Customer Support Team Lead."; page name "QA Tester" but bio: "Jordan Vale has led customer support at Tidewater Booking..."
- Screenshot: shots/821847-signedout-qa-tester-recheck.png

### MP-04 (minor) all signed-in and signed-out pages
- What: Console shows a CORS error and net::ERR_FAILED for a widget-config call to selfimprove-iota.vercel.app on every page; a 404 also shows on some pages.
- Expected: No failing third-party or widget requests on page load.
- Evidence: "Access to fetch at https://selfimprove-iota.vercel.app/api/projects/4d3357e8-.../widget-config ... blocked by CORS policy"; "Failed to load resource: 404" on /dashboard/proof/model, /proof/log, /dashboard/updates, /dashboard/social.
- Screenshot: shots/732534-dashboard-initial.png

### MP-05 (minor) /dashboard/proof/site (site page, signed-in)
- What: The "Unpublish" button sits right next to "View page" with the same visual weight; a single tap can take the public page down.
- Expected: Destructive action is visually separate or needs confirmation.
- Evidence: Pass 2 site page: "View page" and "Unpublish" side by side as outlined buttons, both about 36px tall.
- Screenshot: shots/769029-dashboard_proof_site.png

### MP-06 (minor) /dashboard/proof/model (pass 2)
- What: Sample list box clips the last item; "412 characters" is cut off at the bottom edge.
- Expected: List scrolls clearly or fits; last item fully visible.
- Evidence: "6. Escalation note: calendar..." with "412 characters" partly cut at the box edge.
- Screenshot: shots/782678-dashboard_proof_model-pass2.png

### MP-07 (minor) /dashboard/profile
- What: Profile settings shows the full account email in plain text and a raw Clerk image URL in an editable field.
- Expected: Email is not shown in the profile card header, and internal avatar URLs are hidden behind the avatar picker.
- Evidence: Email "the QA account email" under the name; "AVATAR URL" field shows "https://img.clerk.com/eyJ0eXBlIjoiZGVmYXVsdCIs..."
- Screenshot: shots/834431-dashboard_profile.png

### MP-08 (minor) /dashboard/proof/* (Proof Studio header)
- What: Header has an unlabeled icon button at top right that looks like sign out, sitting beside the menu button on every page; easy to hit by mistake.
- Expected: Sign out is only in the menu, or the icon is labeled.
- Evidence: Icon button at about x=332-376, y=12-56 on every dashboard page; Sign Out is also a link in the menu (href /sign-out).
- Screenshot: shots/761430-dashboard_proof.png

### MP-09 (minor) /dashboard, /dashboard/ai-news, /dashboard/projects, /dashboard/chat
- What: Many tap targets are shorter than the 40px recommended size.
- Expected: Primary touch targets at least 40px tall.
- Evidence: "Open Story" 16px; "View All" 16px; "Click to Start" 32px; "Open workbench" 16px; "Back to Proof Studio" 17px; "Preview Private Page" 34px; "Save Changes" 36px; "Change Avatar" 30px.
- Screenshot: shots/806658-dashboard_projects.png

### MP-10 (minor) /dashboard (home)
- What: Social Drafts card shows a loading-style placeholder as if it were a real draft, and its intro text is very faint.
- Expected: Placeholder is clearly labelled as loading or hidden until a draft exists; intro text has readable contrast.
- Evidence: "Generating today's tweet draft from your latest project context." shown under TODAY'S DRAFT; intro line in very light grey.
- Screenshot: shots/732534-dashboard-initial.png

### MP-11 (minor) /dashboard/social
- What: Page header text is long; the Tweet button is low contrast and its label is hard to read.
- Expected: Short header; buttons with clear label contrast.
- Evidence: Header: "This tab gives you ready-to-edit first-person LinkedIn and X drafts from your latest work." (three lines); "Tweet" button label light on white.
- Screenshot: shots/842036-dashboard_social.png

### MP-12 (minor) /dashboard/proof (hub)
- What: Public status wording differs between cards: the site says "Live" while the public page card says "Published".
- Expected: One status word for the same state.
- Evidence: Step 1 chip "Live"; "Your public page" chip "Published".
- Screenshot: shots/766995-dashboard_proof-pass2.png

### MP-13 (minor) /u/maya-ortiz and /sign-in
- What: Email link and small links are below the 40px target size; "Clerk logo" and "Sign up" links are 14-18px tall.
- Expected: Links and logo tap targets at least 40px.
- Evidence: "maya@example.com" 26px; "Sign up" 18px; "Clerk logo" 14px on /sign-in.
- Screenshot: shots/881136-signedout_u_maya-ortiz.png

### MP-14 (polish) /u/qa-tester (signed out, 404 before publish)
- What: The 404 page is unstyled: no page header or spacing, a bare "Go Home" link.
- Expected: 404 page uses the site layout and button styling.
- Evidence: "Error 404 / Page not found" with "Go Home" as a plain highlighted link at the top of the page.
- Screenshot: shots/875646-signedout_u_qa-tester.png

### MP-15 (polish) /dashboard (home)
- What: Greeting repeats "Welcome to your dashboard" in two places.
- Expected: One welcome line.
- Evidence: Header: "Welcome to your dashboard. Let's start with one focused win." and the card: "Welcome to your dashboard: Project Product Management Starter Build created".
- Screenshot: shots/732534-dashboard-initial.png

## Fine as it is
- No horizontal overflow on any signed-in or signed-out page (0px everywhere).
- No redirects; every signed-in URL loaded at its own path.
- Empty states on Career Map, Proof Studio site, and build log explain the next step.
- Sign-in, sign-up, privacy and terms fit the phone width; forms are readable.
- Filled Career Map and Proof Studio pages (pass 2) keep long titles and bullets inside the card width.
- Activity feed text is readable with clear timestamps.

## Could not check
- Clicking any create, save, publish, tune or sign-out control (excluded by the read-only rule).
- Voice-model demo "Run both" on /u/qa-tester (not visible on the public page at recheck).
- Whether the widget-config request is meant to work; it fails with CORS from the live origin.
- Identity of the 404 resources (only seen as unnamed "Failed to load resource" messages).
- Pass 2 was done once, about 15 minutes after pass 1; no later revisit.

Video: /tmp/claude-0/-home-claude/7ac909e1-d3cf-5aa7-a988-e2d4ed7de92e/scratchpad/qa3/mobile/qa3-dashboard-mobile.mp4
