## 1. FINDINGS TABLE

| ID | Severity | Page + device + slice | What is wrong | Why it matters | Concrete fix |
|---|---|---|---|---|---|
| F-01 | P1 | Pricing, desktop, 1–2 | Free card content ends halfway. Its button sits at the bottom after a large empty gap. | The free tier looks unfinished. Most readers never reach the free action in the first viewport. | Shorten the paid list or remove blank space. Put both buttons level at the top third. |
| F-02 | P1 | Pricing, desktop, 1–2 | The paid card repeats the guarantee three times in different words. | Repetition reads as protesting too much. A sceptical reader trusts the claim less. | Keep one guarantee line under the price. Delete the bold repeat and the line under the button. |
| F-03 | P1 | Pricing, desktop, 2 | The monthly option is a small text link, `303x22`. No trial terms, cancel terms, or total cost are shown. | Users cannot compare `$99` once with `$49.99` per month. Many will suspect a trap. | Show a compact three-line comparison table. State trial length, price after trial, and cancel rule. Make the link at least `44px` high. |
| F-04 | P1 | Pricing, desktop, 1 | The badge says `Best value` with no basis. | With two prices only, the claim is unverifiable. It weakens trust in the whole page. | Remove the badge, or state the basis in numbers, for example cost per day. |
| F-05 | P1 | Pricing, desktop, 1 | The free card promises search links for matched roles. Known audit data shows near-zero postings for exact titles like “AP/AR Process Automation Specialist”. Inferred: the links likely return empty or unrelated results. | The first moment of value can prove the product wrong. That destroys trust before checkout. | Link to broad role searches, not exact invented titles. Show live result counts next to each link. |
| F-06 | P1 | Sign-up, desktop, 1–2 | Copy says the map needs no account. This page demands an account to see the map. | The user feels baited at the first gate. This is a likely exit point. | Let the user see the map first. Ask for email only to save or share it. |
| F-07 | P1 | Sign-up, desktop, 1 | No password rules are shown before the password field. The action reads only “Continue”. | Users expect a blocker after typing. They also do not know what “Continue” triggers. | Show password rules above the field. Rename the button to “Create free account”. |
| F-08 | P1 | Assessment, desktop, 1–2 | Three fields arrive prefilled: “Product Manager”, “3-5 years”, “Employed”. | Many users will submit defaults they never chose. All downstream matching becomes false. | Start every field empty with a “Select…” prompt. Force an active choice. |
| F-09 | P2 | Assessment, desktop, 1 | A “Back” button appears on Step 1 of 5. It looks disabled but still occupies prime space. | A dead control on the first screen signals a broken form. | Hide “Back” on Step 1. Show it only from Step 2 onward. |
| F-10 | P2 | Pricing, desktop, 3 | Footer “Terms” drops alone onto a second row. “Privacy” stays on the row above. | The footer looks broken. Legal links also look hidden. | Use a two-column footer with equal rows. Keep Privacy and Terms together. |
| F-11 | P2 | Pricing, desktop, 3 | Footer labels do not match header labels. Header says “How it works”. Footer says “Career map”. | Users must relearn navigation at the page end. It also suggests three competing entry products. | Use one label set everywhere. Pick one free entry: map or assessment. |
| F-12 | P2 | Sign-up, desktop, 1–2 | The card footer says “Secured by clerk”. | A vendor name adds no user value. It exposes white-label plumbing. | Remove it, or replace it with a plain privacy line. |
| F-13 | P2 | Sign-up, desktop, 2 | The second slice is mostly empty pale background. The legal line floats far below the card. | The page feels padded to two screens. The legal text is easy to miss. | Vertically centre the block. Move the legal line directly under the card. |
| F-14 | P2 | Assessment, desktop, 1 | Header navigation remains active mid-form. No save or progress note is visible. Inferred: a stray click loses all answers. | Experienced users fear losing work in a five-step form. | Hide marketing navigation in the form. Add “Progress saves automatically”. |
| F-15 | P3 | Pricing, desktop, 1–2 | Header and free card both say “Remap my résumé” to a first-time visitor. | “Remap” implies prior work the user has not done. The verb adds friction. | Use “Draw my free Career Map” until a résumé exists. |

## 2. MOBILE-SPECIFIC issues

No mobile screenshots were attached, so mobile behaviour is unverified. Inferred risks follow from the desktop failures.

- Tap targets already fail on desktop. The monthly link is `303x22`. Footer text links are `45x17` and `41x22`. On a phone these will be harder to hit and read.
- Sign-up inputs are `151x32`. That height is below comfortable touch guidance. The logo link is `146x28`.
- The pricing cards stack with equal-height blank space on desktop. On mobile the empty gap in the free card will likely push its button several screens down.
- The assessment page is two screens tall for Step 1 alone on desktop. Five steps will mean a long mobile scroll with five native select menus.
- No sticky header or sticky continue button is visible on desktop. On mobile, a long five-step form without a sticky action forces repeated scrolling to advance.
- Nothing is visibly cut off or overlapping in the attached desktop slices, apart from content split by the slice boundary in pricing slices 1–2.

## 3. COPY AND TRUST

- The FAQ answer on model training is evasive. It mixes two claims: an in-context voice profile, and a separate LoRA fine-tune. A non-engineering reader cannot tell which one they get.
- The same answer uses unexplained jargon: “LoRA adapter”, “weights change”, “untuned base”. The audience is non-engineering professionals. Jargon here reads as bluffing.
- “Verified skill badges anyone can check” names no verifier. A sceptical reader will ask: verified by whom, against what standard?
- The portfolio domain is shown as `yourname.myaiskilltutor.app`, while the product lives on `.com`. The mismatch reads as a free-tier subdomain, not a professional site.
- The guarantee is stated three times on one card. Honest pricing needs it once. Repetition suggests the seller expects disbelief.
- “Best value” is asserted with no numbers. “No auto-renewal” is then repeated under the button. Neither claim is independently checkable on the page.
- The strongest trust copy is also the most damaging: “Nobody can promise that” on getting a job. It follows a sales page built entirely around career-switch outcomes.
- The no-account promise on pricing collides with the account wall on sign-up. The same collision appears on assessment: “No account required” above, “Sign in” below.
- Three free-entry concepts compete across these screens: Career Map, Remap my résumé, and AI-readiness assessment. A first-time visitor cannot tell which door is the real one.
- Known context makes the free-tier promise fragile. Model-written exact titles with near-zero real postings, plus keyword-string search links, will be exposed the moment the user clicks through.

## 4. CONVERSION

Most likely drop point one is the pricing card pair. The free button sits below a large blank gap, the paid card repeats itself, and the monthly alternative hides in a small link. The user must do the comparison maths alone.

Most likely drop point two is the sign-up wall. Pricing sells “free with no account”. Sign-up then demands first name, last name, email, and password before any value is visible. That contradiction will cost more than any button colour.

Most likely drop point three is Assessment Step 1. Prefilled defaults teach the user that answers do not matter. A five-step form that looks careless at Step 1 will not be finished honestly.

Single change to test first: remove the account wall between pricing and the map. Deliver the free map on résumé upload, then ask for email once, to save and share the result. This tests the core promise on the pricing page against actual behaviour.

## 5. TOP 5 improvements

1. Remove the forced account creation before the free map, and ask for email only after the user sees matched roles.
2. Fix the pricing cards so both actions sit in the first viewport, and state the monthly terms in full next to the `$99` price.
3. Replace exact invented role titles in job links with broad searches, and show a live posting count beside each link.
4. Clear all prefilled defaults in the assessment and hide the Back button on Step 1.
5. Rewrite the model-training FAQ answer in plain language that states exactly which method the buyer receives.
