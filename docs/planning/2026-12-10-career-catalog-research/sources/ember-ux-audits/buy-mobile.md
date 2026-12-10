# 1. FINDINGS TABLE

| ID | Severity | Page + device + slice | What is wrong | Why it matters | Concrete fix |
|---|---|---|---|---|---|
| F1 | P0 | Sign-up mobile 1; Pricing mobile 1 | Sign-up says “Create your account to see which AI roles fit” but pricing says “Draw your 4-role Career Map for free with no account” | The user is blocked by the opposite promise at the point of commitment | Remove the account wall before the map preview or rewrite both pages to state one order |
| F2 | P0 | Sign-up mobile 1–2 | The form is below three stacked MAP, LEARN and PROVE cards and its heading is cut at the bottom of slice 1 | A user who arrived to sign up must scroll a full screen before Google, email or password is visible | Put the account card first on mobile and move the three cards below the form or to one line |
| F3 | P1 | Pricing mobile 1–3 | The paid CTA, “Get 90-Day Access — $99”, is not visible until slice 3 on a five-screen page | Most mobile users will not scroll far enough to reach the only buy action | Add a sticky footer bar on mobile with “$99 for 90 days” and the buy button |
| F4 | P1 | Pricing mobile 1–2; Assessment mobile 1–2 | The header CTA “Remap my résumé” appears on pricing and assessment but not on sign-up, and slices 2–5 show no repeated header | The main action disappears after the first screen and differs between pages, inferred not sticky | Use one persistent header on all three pages with logo, wordmark, sign-in and one primary CTA |
| F5 | P1 | Pricing mobile 1 | The top-left logo is an icon with no wordmark, while sign-up mobile 1 and the footer show icon plus “My AI Skill Tutor” | Brand recognition and the logo tap target are weak and inconsistent | Show the wordmark in the mobile header on every page or make the icon clearly a home link with a larger target |
| F6 | P1 | Sign-up mobile 2–3 | Optional “First name” and “Last name” fields come before required email and password | Optional friction is placed first and pushes the required fields and Continue button down the page | Put email and password first, Google above them, and names in optional step 2 or remove them |
| F7 | P1 | Sign-up mobile, page facts | 11 links or buttons are under 32px in one dimension, including “Continue with Google 268x32” and two inputs at 268x32 | Small heights increase mis-taps on a form page, especially for older users | Set all form controls and buttons to at least 44px high and full width on mobile |
| F8 | P1 | Assessment mobile 2, page facts | “Sign in 45x17”, “How we use your answers 174x22” and “Terms 41x22” are under 32px high | The privacy explanation and sign-in escape are hard to tap where trust matters most | Give each text link at least 44px tap height with vertical padding |
| F9 | P1 | Assessment mobile 1 | Step 1 pre-selects “Product Manager”, “3–5 years” and “Employed” | Users can continue with answers they never chose, so the result may describe someone else | Start selects empty with a placeholder and require an explicit choice for required fields |
| F10 | P1 | Assessment mobile 1–2 | Step 1 has five fields, three selects, one optional text field and one optional select | The “~2 minutes” promise looks long before the user starts, and optional fields are mixed with required ones | Keep step 1 to category and experience, move company size and situation later, and mark required clearly |
| F11 | P2 | Assessment mobile 2 | “Back” is shown greyed on Step 1 of 5 | A disabled control on the first step wastes width and signals that the flow is already stuck | Hide Back on step 1 |
| F12 | P1 | Pricing mobile 2–3 | The $99 card repeats “one-time”, “no subscription” and “7-day money-back guarantee” three times | Repetition reads as protesting too much and pushes features further down | Keep the price line once under $99 and keep the full-refund sentence once in green |
| F13 | P1 | Pricing mobile 3 | The $49.99 per month option is a text link under the $99 button, while the card badge says “Best value” | The hidden alternative undermines the badge claim and looks like a dark pattern | Show both prices in equal type in the card or remove the “Best value” badge |
| F14 | P2 | Pricing mobile 1–2 | The free tier includes “a plan for your public portfolio site”, and the paid tier includes “Your own public portfolio site” | The user cannot tell what is free planning versus paid building | Rename the free bullet to “a gap-closing plan” and reserve “site” language for paid |
| F15 | P1 | Pricing mobile 2–3 | The paid bullet shows the placeholder “(yourname.myaiskilltutor.app)” | A fake placeholder URL in the paid card makes the product look unfinished | Show a real example site or shorten to “yourname.yoursite.com” with a live linked example |
| F16 | P1 | Pricing mobile 4 | The answer to “Is the model really trained on my work?” starts “It can be”, then describes a voice profile in context, then a LoRA adapter | The paid claim changes meaning within one answer and uses engineering jargon for non-engineers | Split the answer into two plain lines, state which tier gets each method, and remove “LoRA”, “base model” and “untuned base” or gloss them |
| F17 | P1 | Sign-up mobile 1 vs Pricing mobile 4 | Sign-up promises “build the proof that gets you hired”, but pricing FAQ says “Nobody can promise that” about getting a job | A sceptical reader sees the hiring promise retracted three pages later | Change sign-up to “build proof you can show an employer” everywhere |
| F18 | P2 | Pricing mobile 5 | FAQ says of the résumé “We use it to draw your map and nothing else” | An absolute privacy claim is unverifiable and no retention or deletion detail supports it here | State retention period and deletion path in the same answer, matching the free card claim in slice 2 |
| F19 | P2 | Pricing mobile 3 | Paid bullets claim “Verified skill badges anyone can check” but no verifier, standard or checking page is named | “Verified” is the trust core of the paid tier and it is bare assertion on this screen | Name who verifies, what is tested, and link one live badge check |
| F20 | P2 | Pricing mobile 3 | “Keep your earned badges and read-only portfolio site live forever after 90 days” | “Forever” is an unbounded promise from a 90-day product with no terms shown | Replace with a defined period or state the condition, for example “for as long as your account exists” |

# 2. MOBILE-SPECIFIC ISSUES

- Tap targets fail on sign-up and assessment per page facts, see F7 and F8, while pricing passes with 0 under 32px.
- Sign-up inputs are shown at 32px high in the automated facts, below the 44px platform guidance for touch.
- Pricing is 3295px and five screens tall, and the buy button sits around the middle of slice 3.
- The free card in pricing slices 1–2 and the paid card in slices 2–3 are stacked, so the user must memorise free bullets for two screens before judging paid bullets.
- No header or buy bar repeats in pricing slices 2–5, inferred: the header is not sticky, so the primary CTA is lost after slice 1.
- Sign-up slice 3 repeats most of slice 2 with the Google button cut at the top edge, which is a slice join artifact, not a product overlap.
- Slice-boundary cuts such as “Questions people ask first” at the bottom of pricing slice 3 and “Current situation” at the bottom of assessment slice 1 are scroll continuations, not lost content.
- Assessment select chevrons sit almost on the right border in slices 1–2, which weakens the affordance that the field is a dropdown.
- The sign-up Continue button has a small pale triangle after the label that reads as a play icon rather than a submit arrow.
- Footer links in pricing slice 5 and assessment slice 2 are readable and well spaced visually, but the assessment text links under the card fail the height facts in F8.

# 3. COPY AND TRUST

- “The map is free. Building the proof is one plan.” in pricing slice 1 is abstract, and “the proof” and “one plan” are not defined until two screens later.
- “90-Day Pass · Best value” is asserted for the only highlighted plan, then contradicted by the cheaper monthly link in slice 3.
- The guarantee is stated under $99, again in green, and again under the button in pricing slices 2–3, which reduces rather than increases belief.
- “Verified skill badges” in pricing slice 3 names no verifier, and “add them to LinkedIn” does not state that LinkedIn displays verification.
- “Custom AI workflow tools tuned on your own examples” in pricing slice 3 is undefined for the audience, and the FAQ in slice 4 then uses “LoRA adapter”, “open model”, “weights change” and “untuned base”.
- That jargon sits directly against “Do I need to know how to code? No.” in pricing slice 5, so the sceptical reader is told no coding is needed in language that needs coding knowledge.
- “gets you hired” on sign-up slice 1 conflicts with “Nobody can promise that” on pricing slice 4.
- “live forever” in pricing slice 3 and “nothing else” in pricing slice 5 are absolute claims with no supporting detail on the same screen.
- “Remap my résumé” is repeated as the header CTA, the free card button and the assessment header CTA, while the paid action uses a different label, so the loop back to the free tool competes with checkout.
- The email ask appears on sign-up as a full registration form with optional names first, although pricing slice 1 promised the map needs no account and assessment slice 1 promises no account is required.

# 4. CONVERSION

The highest drop risk on these screens is the sign-up contradiction in F1 combined with the buried form in F2, because the user clicks pricing promises of “no account” and lands on an account wall above the fold. The second drop risk is pricing scroll length in F3, because the $99 decision is not reachable until slice 3 and the free alternative is a prominent “Remap my résumé” button in slice 2. The third drop risk is trust loss in the FAQ, slices 4–5, where jargon and the retracted hiring promise arrive just before the footer.

Test first: remove the pre-map account wall by letting the user see the free map result, then ask for email or account creation on the result screen.

# 5. TOP 5 IMPROVEMENTS

1. Make sign-up match the “no account” promise by deferring account creation until after the free map preview.
2. Move the sign-up form above the MAP, LEARN and PROVE cards and drop optional name fields to a later step.
3. Add a sticky mobile buy bar on pricing with price, guarantee and the $99 button from slice 1 to the FAQ.
4. Rewrite the model-training FAQ in plain language, name the verifier behind the badges, and remove “forever” and “gets you hired”.
5. Raise every mobile tap target to at least 44px high and start assessment selects empty with required fields only on step 1.
