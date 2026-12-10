# QA and UX audit of the live site — December 10, 2026

Scope: 12 public pages on www.myaiskilltutor.com at desktop (1440×900) and iPhone 14 size, plus one end-to-end run of the free Career Map with a fictional accounts-payable résumé. Nothing in the product was changed.

How it was done:

- **Automated checks** (Playwright driving Chrome): status codes, console errors, failed requests, horizontal overflow, small tap targets, tiny text, missing alt text, broken internal links.
- **Ember review**: 95 screenshots were sent to Meta's Ember model in seven batches, each asked for a severity-ranked findings table. Its full reports are in `sources/ember-ux-audits/`.
- **My own check**: I opened the screenshots and the code for every item in the "Confirmed" list below. Items in the "Reported by Ember" list I did not check one by one.

## What passed

| Check | Result |
|---|---|
| Page loads (12 pages × 2 sizes) | all returned 200 |
| Console errors and failed requests | none on any page |
| Horizontal overflow on mobile | none |
| Internal links found on those pages | 70 checked, 0 broken |
| Canonical tag and meta description | present on all 12 |
| Images without alt text | none |
| Career Map flow, résumé in to result out | worked; result page reached |

So nothing is broken in the sense of erroring. The problems are in trust, layout on mobile, and wording.

## Confirmed problems (I checked each one)

| # | Where | Problem | Fix |
|---|---|---|---|
| 1 | Result page, top | The page says "Backed by 4 lines of what you wrote" and the card below lists 3 quotes. The first number counts translation rows (`career-map-result.tsx:212`), the second counts the role's quotes. Same pattern in `route-career-map-view.tsx:63`. | Count the same list in both places. |
| 2 | Result page | The top match was "AP/AR Process Automation Specialist". That exact title had 0 US postings in the 30-day count. The three search strings under it do not contain the title. | The catalog work in the main report. |
| 3 | Result page, mobile | In the route diagram, "Internal Audit & Controls Analytics Specialist" runs past the right edge of its card, and the green route line is drawn across the "You were here · Finance-Accounting" label. See `screenshots/map-result-mobile-2.png`. | Wrap diagram labels on narrow screens and move the label clear of the line. |
| 4 | Result page, mobile | A fixed "$99 90-Day Pass" bar sits over the bottom of every screen, including the first one, before any evidence is shown. Text fades underneath it. | Show the bar only after the reader passes the top-match card, and pad the page bottom by the bar's height. |
| 5 | Result page | One offer has three names ("Start building", "Get 90-Day Access — $99", "$99 90-Day Pass"). The price line reads "$99 one-time · no subscription … Prefer monthly? $49.99/mo." | One name, one sentence for both prices. |
| 6 | Result page | The summary paragraph in the page header is repeated word for word inside the top-match card. | Use the card for what is missing and what to do next. |
| 7 | Result page | 24 LinkedIn and Indeed buttons are 28px tall (86×28 and 76×28). The Privacy Policy link on /map is 17px tall. | 44px minimum on mobile. |
| 8 | Home and /map, mobile | The "What did you do before?" chips are cut off mid-word ("Project / Program Mgm") with no sign that the row scrolls. See `screenshots/home-mobile-1.png`. | Let the chips wrap. |
| 9 | Sign-up page | The page says "Create your account to see which AI roles fit". Pricing says the map is "free with no account", and it is. | Change the sign-up line. |
| 10 | Remapped detail pages | Heading reads "What a AI Product Manager does" (`app/remapped/[slug]/page.tsx:158`). | Pick "a" or "an" from the title's first sound. |

## Reported by Ember, not individually checked

These read as plausible from the screenshots I did open. Treat them as a to-check list.

- **Assessment, step 1:** three fields arrive pre-filled ("Product Manager", "3–5 years", "Employed").
- **Pricing:** the guarantee is stated three times on the paid card; the monthly option is a small text link; a "Best value" badge has no stated basis; the free card has a large empty gap before its button.
- **Home:**
  - The video poster crops text at the right edge.
  - The fictional example person's portfolio card carries a "Live" label.
  - Two different address formats appear for the portfolio (`yourname.myaiskilltutor.app` and `myaiskilltutor.com/u/…`).
  - The first statistic is about laid-off game workers while the chips address operations, sales and marketing.
  - Source lines are not linked.
  - "Verified skill badge" is claimed several times without showing one.
- **Result page:**
  - "Becomes" lines overstate the source line ("led an invoice team" becomes "building automated invoice processing workflows").
  - The gap list does not say which role each gap belongs to.
  - Labels such as "Evals line" and "Product line" are unexplained.
  - The fourth option rests on one generic quote and is shown with the same confidence as the first.
- **Remapped list:** the headline says one new career a week, and five entries share one date.
- **Remapped detail, mobile:** no call to action for five screens in a row; "other stops" on the diagram have no evidence of demand.
- **Career tools page:** three layers of navigation; a warning that answers are not saved; text saying the exercises run "without an AI service" under an AI brand.
- **Sign-up, mobile:** the form sits below three stacked cards; optional name fields come before email.

## Where Ember expects people to leave

All seven reports name the same moment as the largest risk: the first click on a LinkedIn or Indeed button under the top match. The visitor has been shown a title that employers rarely post, clicks a search that does not contain it, and lands on unrelated results.

The second is the price appearing before the evidence on the result page.

Its suggested first test: replace the three search strings on the top-match card with one line giving the closest real hiring title, its current posting count, and the date checked.

## Not covered

- Anything behind sign-in (dashboard, chat, course, projects, profile). The site uses a production login and I do not enter passwords on live sites.
- Checkout and payment.
- The email capture step on the result page.
- The lower part of long mobile pages: Ember saw the first 6 of 17 screens on home and 6 of 14 on the result page.
- Gallery, Learn, Employers: automated checks only, no Ember review.
- Safari and Firefox, screen readers, load speed.

One test map from this run is stored in production: `/map/E2T0bKn7pB36Y_mmFj7q4cc0qw4xQ40n` (fictional person "Dana Whitfield").
