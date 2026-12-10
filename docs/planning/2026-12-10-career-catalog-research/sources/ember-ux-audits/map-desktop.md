## 1. FINDINGS TABLE

| ID | Severity | Page, device, slice | What is wrong | Why it matters | Concrete fix |
|---|---|---|---|---|---|
| F-01 | P1 | [/map], desktop, input-1 | Privacy assurance sits below the CTA; the `Privacy Policy` link is 93×17px | The user must paste sensitive résumé text before seeing who receives it, how long it is kept, or how deletion works | Move retention, sharing, and deletion terms above the textarea; make the policy link at least 44px high |
| F-02 | P1 | [/map], desktop, input-1 | The empty textarea dominates the card and shows `0 / 20,000 characters`, while nearby copy says 1–2 lines work | The form looks like a long writing task and contradicts the low-effort promise | Start with a short field that expands on use; say “1–2 lines are enough” and show the character limit only near the limit |
| F-03 | P1 | [/map], desktop, input-1 | `Upload a file` and `Describe your last job` show no accepted formats, size limit, or separate instructions; the CTA still says `Remap my résumé — free` | Users cannot predict what happens next or whether their file will be accepted | Give each tab its own helper text and CTA label: file types and size, short-description guidance, or résumé mapping |
| F-04 | P2 | [/map], desktop, input-1–2 | Automated checks found `INPUT 1x1`, `Privacy Policy 93x17`, and `verified skill badge 143x20` | Important trust and proof links are easy to miss or tap inaccurately | Make every interactive element at least 32px high on desktop and 44px high on touch devices; audit the 1×1 input |
| F-05 | P2 | [/map], desktop, input-1 | Only four quick-start categories are shown, with no “Other” route or explanation that tapping inserts editable text | People outside operations, project management, sales, and marketing may assume the product is not for them | Add an example-based starter and state clearly that each tap only fills editable draft text |
| F-06 | P2 | [/map], desktop, input-2 | `Terms` is orphaned alone on a second footer line; footer navigation differs from header navigation | The footer looks unfinished and the site structure feels inconsistent | Balance the footer on one row and use one consistent navigation set, or clearly label company and product links |
| F-07 | P1 | [/map result], desktop, result-1–2 | The hero says `Backed by 4 lines of what you wrote`; the top-match card says `What counted from what you wrote (3)` and lists three quotes | A visible counting error undermines the central “quoted evidence” claim | Generate both numbers from the same quotes array and add an automated count check before publication |
| F-08 | P1 | [/map result], desktop, result-1 | The $99 sales box appears before the quoted evidence, skill translation, gaps, or builder plan | The user is asked to pay before seeing enough proof that the match is credible | Move the purchase box below the evidence and gap sections; keep the hero focused on the match |
| F-09 | P1 | [/map result], desktop, result-1 | The box says `$99 one-time · no subscription`, then offers `$49.99/mo` | “No subscription” and a monthly price appear contradictory | State exactly what renews, what happens after 90 days, how cancellation works, and which plan is recommended |
| F-10 | P1 | [/map result], desktop, result-1–2 | The route diagram uses above-line and below-line labels inconsistently, has two disconnected line segments, and ends with unexplained `Finance-Accounting` and `Operations` pills over a large blank area | The main visual explanation looks broken and adds no decision value | Replace it with a simple four-node timeline, consistent labels, a named legend, and no dead space |
| F-11 | P1 | [/map result], desktop, result-2 | The exact top-match title is not used in its suggested searches; one search is the broader `accounts receivable analyst`; the heading admits users must `(search live boards yourself)` | Users can land on broad or empty live searches and conclude that the matched roles do not exist | Use recognisable adjacent titles, label these as starter keywords, or remove board buttons until live demand is verified |
| F-12 | P1 | [/map result], desktop, result-2–3 | There are 26 sub-32px controls; each `LinkedIn →` button is 86×28px and each `Indeed →` button is 76×28px, repeated for every search string | The easiest action buttons are also the smallest, and 24 board choices create clutter | Reduce to one primary search action per role, make it at least 44px high, and offer the second board as a secondary text action |
| F-13 | P1 | [/map result], desktop, result-2–3 | Evidence is expanded for the top match but collapsed for Options 2–4; search buttons are inline on the top card but stacked underneath text on the alternate cards | Users must work harder to inspect alternatives, and the four cards do not behave consistently | Show at least the first quote by default on every card and use one consistent search layout |
| F-14 | P2 | [/map result], desktop, result-3 | Alternate cards use unexplained labels such as `Evals line`, `Operations line`, and `Product line`; `Good fit` and `Stretch` have no stated criteria | Non-engineering users cannot tell why roles differ or how much extra work each requires | Replace taxonomy labels with plain consequences, such as “Closest alternate” or “Stretch: learn two new tools first” |
| F-15 | P1 | [/map result], desktop, result-4 | `Becomes` inflates the source line: leading an invoice team becomes “Building automated invoice processing workflows”; assisting audits becomes “Conducting audit and compliance analytics” | Skeptical users will see experience being overstated and may distrust every translated skill | Rename the column to `Groundwork for` and use accurate verbs such as “prepare for” or “foundation for” |
| F-16 | P2 | [/map result], desktop, result-4 | Each translation explanation mostly paraphrases the original quote in generic language | The section repeats the résumé without adding a hiring-relevant outcome | Replace filler with the observable signal an employer can verify, such as volume, accuracy, risk prevented, or people trained |
| F-17 | P1 | [/map result], desktop, result-5 | The gap list mixes items apparently belonging to different roles, with no role label on any gap | A top-match-focused user sees SQL, audit scripting, and SaaS onboarding gaps without knowing which role each belongs to | Group gaps under the top match first, then label gaps for each alternate role separately |
| F-18 | P1 | [/map result], desktop, result-5 | The final attached slice ends with three plan cards and shows no email field or primary purchase CTA | After a 5,194px page, the user is left with demo and badge links instead of one clear next step | End the page with email capture, builder steps, price, guarantee, and one primary CTA |
| F-19 | P2 | [/map result], desktop, result-5 | `dana-voice, tuned on your invoice processing and training notes` asks for “10 or more samples” and explains tuning only as “voice profile + examples in context” | The effort, privacy risk, and actual benefit are all unclear | Say how long sampling takes, whether samples stay private and editable, and what output the user receives |
| F-20 | P2 | [/map result], desktop, result-1 | Result-page navigation disappears, leaving only `Copy link` and `Start building`; the personalised page prominently displays Dana Whitfield’s name | Users lose normal wayfinding, and sharing may expose more personal context than they expect — inferred from the visible name and quotes | Restore minimal navigation and warn that a copied link shows the recipient’s name and quoted résumé lines |
| F-21 | P2 | [/map result], desktop, result-1–2 | The hero paragraph is repeated almost verbatim in the top-match card | Repetition makes a six-screen page feel padded rather than thorough | Keep one short hero sentence and start the card directly with evidence |
| F-22 | P3 | [/map], desktop, input-1 | The copy claims `83 AI-era roles across 12 industries and three alternate paths` without a visible source, date, or example | Large catalog numbers read as marketing assertions rather than verifiable facts | Link the claim to examples or soften it to a plain catalog statement with a date |

## 2. MOBILE-SPECIFIC ISSUES

No mobile screenshots are present in the attached set, so mobile behaviour cannot be verified from the supplied evidence. The attachment list contains only the seven desktop slices named in the brief.

The following risks are **inferred** from the desktop layouts and automated target sizes:

1. The 28px-high LinkedIn and Indeed buttons will be unreliable thumb targets — F-12.
2. The three-column alternate-role cards, two-column “translated” rows, and horizontal route diagram have no visible mobile pattern and may stack into a much longer page — inferred.
3. The result page is already 5,194px and six desktop screens tall, so the mobile scroll burden is likely to be substantially worse — inferred.
4. No sticky email or purchase CTA is visible in the desktop slices, so the main action may disappear during a long mobile scroll — inferred.
5. Small inline links such as `See live demo.` and `Privacy Policy` need direct 390px testing — inferred.

## 3. COPY AND TRUST

- **The evidence count contradicts itself.** `Backed by 4 lines` beside three visible quotes is the fastest way to lose a sceptical reader.
- **The job-search promise is weaker than the headline promise.** The page promises matched roles and search strings, then says users must search live boards themselves.
- **The matched titles do not match the searches.** If the exact AI-era title has almost no postings, sending users to generic keyword searches exposes the gap immediately.
- **“Becomes” overclaims.** The disclaimer that these are not existing skills appears in section introduction copy, while each row still uses inflated achievement verbs.
- **“Verified” is not explained.** The page does not say who verifies a badge, what evidence is checked, or what a hiring manager can inspect.
- **The pricing sentence contradicts itself.** `$99 one-time · no subscription` followed by `$49.99/mo` needs a plain billing explanation.
- **The same sale is made repeatedly.** The proof tool and badge are linked on the input page, sold in the result hero box, repeated as two buttons in the plan section, and linked again inside Card 1.
- **The product repeats itself.** The top-match explanation appears in the hero and again in the top-match card.
- **Jargon is aimed at non-engineers.** `Evals line`, `dana-voice`, `voice profile + examples in context`, and `Remapped` are not explained in user language.
- **Personalisation creates a privacy question.** `dana-voice` and a prominent `Copy link` button make the cost of sharing unclear.

## 4. CONVERSION

No hard P0 blocker is visible in the screenshots — the stated automated checks found no console errors, broken internal links, or horizontal overflow — but the likely drop points are trust failures, not broken controls.

Most likely drop-off order:

1. **Input page:** users hesitate to paste a résumé into a large empty field before privacy terms are prominent.
2. **Result hero:** users see the $99 ask before any quoted evidence.
3. **Suggested searches:** users leave for LinkedIn or Indeed and may find no exact-title jobs.
4. **Long result page:** users must scroll through repetition, collapsed evidence, and mixed gaps before finding the next step.

**Single change to test first:** move the $99 purchase box from the result hero to below the quoted-evidence and gap sections, then measure email starts and purchase initiations per result-page view.

## 5. TOP 5 IMPROVEMENTS

1. Delay the $99 pitch until after the evidence, and explain one-time versus monthly billing in one unambiguous sentence.
2. Replace invented-title search buttons with recognisable adjacent titles, or remove the board links until real posting demand can be shown.
3. Put privacy, retention, sharing, and deletion terms above the résumé field, shrink the initial textarea, and add a visible example result.
4. Show quoted evidence by default for every role, group gaps by role, and change “Becomes” to accurate groundwork language.
5. Consolidate the 24 small board buttons into four large primary actions and end the result page with one clear email-and-purchase next step.
