import {
  LEGAL_LAST_UPDATED,
  LEGAL_OPERATING_STATE,
  LEGAL_OPERATOR_NAME,
  LEGAL_SITE_URL,
  contactLink,
  type LegalDocument,
  type LegalSection,
} from "@/components/legal/legal-types";

/**
 * Terms of Service content. Billing statements follow lib/billing.ts and
 * lib/stripe-server.ts:
 * - Primary offer: 90-Day Career Switch ($99 one-time for 90 days, mode=payment,
 *   no trial, no auto-renewal, 7-day money-back guarantee on request).
 * - Secondary recurring plan: monthly ($49.99/month) subscription via Stripe
 *   Checkout in subscription mode with a 7-day free trial and the Stripe
 *   billing portal behind "Manage billing".
 * - The yearly ($299/year) plan is no longer sold (the checkout route refuses
 *   it), but existing annual subscriptions keep renewing, so the terms still
 *   cover them in one line.
 */

export const PASS_PLAN_NAME = "90-Day Career Switch";
export const PASS_PRICE_LABEL = "$99 one-time";
export const PASS_DURATION_DAYS = 90;
export const PASS_REFUND_DAYS = 7;
export const PLAN_NAME = "Monthly plan";
export const PLAN_PRICE_LABEL = "$49.99 per month";
export const PLAN_ANNUAL_PRICE_LABEL = "$299 per year";
export const PLAN_TRIAL_DAYS = 7;
export const MANAGE_BILLING_LABEL = "Manage billing";

const sections: LegalSection[] = [
  {
    id: "agreement",
    title: "These terms",
    blocks: [
      {
        kind: "p",
        text: `These terms are an agreement between you and ${LEGAL_OPERATOR_NAME} ("we", "us"), which runs ${LEGAL_SITE_URL} from ${LEGAL_OPERATING_STATE}, USA. By using the site, drawing a career map or creating an account, you agree to them. If you do not agree, do not use the service.`,
      },
      {
        kind: "p",
        text: ["Our ", { text: "Privacy Policy", href: "/privacy" }, " explains what we do with your information. It is part of these terms."],
      },
    ],
  },
  {
    id: "the-service",
    title: "What the service is",
    blocks: [
      {
        kind: "p",
        text: "We help people map their work experience to AI-era job titles and build public proof of their skills. The free career map and the AI readiness assessment need no account. Paid access adds your public portfolio site with a live interactive proof tool, verified skill badges, custom AI profile tools, build logs, guided skill modules, an AI coach, and daily AI news.",
      },
      {
        kind: "p",
        text: "We may change, add or remove features. If we remove something central to the paid plan, we will tell you first.",
      },
    ],
  },
  {
    id: "eligibility",
    title: "Who can use it",
    blocks: [
      {
        kind: "p",
        text: "You must be at least 16 to use the service and at least 18 to buy the paid plan. You are responsible for your account and for keeping your sign-in secure. Tell us if you think someone else is using it.",
      },
    ],
  },
  {
    id: "plan-and-billing",
    title: "Paid pass, subscriptions, refunds and cancelling",
    blocks: [
      {
        kind: "list",
        items: [
          "The first tailored job application is free. The separate job search pass costs $19 once for 30 days of additional tailored applications and interview preparation. It does not renew automatically. You submit applications on the employer’s website.",
          `Primary option, "${PASS_PLAN_NAME}": ${PASS_PRICE_LABEL} grants ${PASS_DURATION_DAYS} days of full paid access from payment. It has no free trial and does not auto-renew. When the ${PASS_DURATION_DAYS} days end, paid coaching and editing tools lock while your earned verified skill badges stay verifiable permanently and your published public portfolio site remains live read-only; you can buy another ${PASS_DURATION_DAYS}-day pass or switch to a subscription anytime.`,
          [
            `7-day money-back guarantee (${PASS_PLAN_NAME}): if you buy the ${PASS_PLAN_NAME} one-time pass and request a refund within ${PASS_REFUND_DAYS} days of purchase by emailing `,
            contactLink,
            " from your account address, we will refund your $99 payment in full.",
          ],
          `Optional ${PLAN_NAME.toLowerCase()}: you may choose a recurring subscription at ${PLAN_PRICE_LABEL} (or the price shown at checkout) instead of the pass. It includes the same paid features. Payments are handled by Stripe.`,
          `Monthly subscriptions start with a ${PLAN_TRIAL_DAYS}-day free trial. You need to add a card to start the trial, and we email you a reminder before it ends. If you cancel before the trial ends, you are not charged.`,
          "If you do not cancel a monthly subscription before the trial ends, your card is charged $49.99, then again each month until you cancel.",
          `We no longer offer the ${PLAN_ANNUAL_PRICE_LABEL} plan to new customers. If you already have it, it keeps renewing at $299 each year until you cancel, and the rules here for recurring subscriptions apply to it.`,
          [
            `You can cancel or change a recurring plan at any time with the "${MANAGE_BILLING_LABEL}" button at the top of your dashboard, which opens your billing page at Stripe. You can also email `,
            contactLink,
            " from your account address and we will do it for you.",
          ],
          "When you cancel a recurring subscription, you keep access until the end of your trial or of the month or year you have paid for, and you are not charged again.",
          "If a subscription payment fails, we may pause your access to paid editing features until it goes through.",
          "Recurring subscription charges after a trial ends are not refundable, except where the law requires a refund.",
          "If we change subscription prices, we will tell you before the new price applies to you, and you can cancel before it does.",
        ],
      },
    ],
  },
  {
    id: "your-content",
    title: "Your content",
    blocks: [
      {
        kind: "p",
        text: "Your content is what you submit: résumé text, answers, writing samples, proof site text, build log posts and anything else you add. You own your content.",
      },
      {
        kind: "p",
        text: "You give us permission to store, copy, process and display your content, and to send it to the companies that run our features (such as OpenAI for AI features), only as needed to provide the service to you. For content you publish, you also give us permission to host it, show it to anyone who visits, list it in our directory and sitemap, and show previews of it, for as long as it stays published. This permission ends when you delete the content or unpublish it, except for copies we must keep by law or that sit in backups for a time.",
      },
      {
        kind: "p",
        text: "You confirm that you have the right to submit your content, and that it does not break the law or anyone else's rights.",
      },
    ],
  },
  {
    id: "public-pages",
    title: "Public pages are public",
    blocks: [
      {
        kind: "p",
        text: "When you publish your portfolio site, verified skill badges, custom AI profile or build log posts, anyone on the internet can see them, search engines can index them, and your profile appears in our employer talent directory. Others may copy what they see before you take it down. A published custom AI profile can repeat facts from your writing samples in new words.",
      },
      {
        kind: "p",
        text: "A career map link works for anyone who has it. Share it only with people you choose.",
      },
    ],
  },
  {
    id: "acceptable-use",
    title: "What you must not do",
    blocks: [
      {
        kind: "list",
        items: [
          "Do not upload or paste other people's personal information, such as someone else's résumé, without their permission.",
          "Do not impersonate anyone, or publish false claims about your own experience or skills.",
          "Do not try to get at other people's maps, accounts or data, for example by guessing map links, and do not try to get around our rate limits or security.",
          "Do not abuse the free tools: no automated or bulk use, no scraping, and no using them to build a competing service.",
          "Do not use a custom AI model or any other feature to write spam, harassment, scams or anything illegal, or to try to pull other people's information out of it.",
          "Do not upload malware or anything that could harm the service or other users.",
        ],
      },
      {
        kind: "p",
        text: "We may remove content that breaks these rules.",
      },
    ],
  },
  {
    id: "ai-output",
    title: "AI output and career advice",
    blocks: [
      {
        kind: "p",
        text: "Much of what the service produces is written by AI. It can be wrong, incomplete or out of date. Check it before you rely on it or publish it.",
      },
      {
        kind: "p",
        text: "A career map, the titles in it and any other suggestion we make are starting points to think with. They are not a job offer, a prediction that you will be hired, or professional career, legal or financial advice. We do not promise that using the service will get you a job, a raise or any particular result.",
      },
    ],
  },
  {
    id: "ending",
    title: "Ending your account",
    blocks: [
      {
        kind: "p",
        text: ["You can stop using the service at any time. To delete your account and your information, email ", contactLink, " from your account address."],
      },
      {
        kind: "p",
        text: "We may suspend or close your account, or remove published content, if you break these terms, if the law requires it, or to protect other people or the service. Where we reasonably can, we will tell you why first.",
      },
    ],
  },
  {
    id: "our-property",
    title: "Our site and software",
    blocks: [
      {
        kind: "p",
        text: "The site, its design, software and our own content belong to us. You may use them only to use the service as these terms allow.",
      },
    ],
  },
  {
    id: "disclaimers",
    title: "No guarantees",
    blocks: [
      {
        kind: "p",
        text: 'We work to keep the service useful and available, but we provide it "as is" and "as available". As far as the law allows, we do not promise that it will be error-free, uninterrupted or fit for a particular purpose, or that AI output will be accurate.',
      },
    ],
  },
  {
    id: "liability",
    title: "Limits on our liability",
    blocks: [
      {
        kind: "p",
        text: "As far as the law allows, we are not liable for indirect or consequential losses, such as lost income, lost job opportunities or lost data, arising from your use of the service.",
      },
      {
        kind: "p",
        text: "As far as the law allows, our total liability to you for any claim about the service is limited to the greater of the amount you paid us in the 12 months before the claim, or $100.",
      },
      {
        kind: "p",
        text: "Some places do not allow these limits, so they may not all apply to you. Nothing in these terms limits rights you have under consumer protection laws that cannot be waived.",
      },
    ],
  },
  {
    id: "governing-law",
    title: "Governing law",
    blocks: [
      {
        kind: "p",
        text: `These terms are governed by the laws of the State of ${LEGAL_OPERATING_STATE}, USA, without regard to its conflict of law rules. Any dispute will be handled by the state or federal courts in ${LEGAL_OPERATING_STATE}, unless the law where you live gives you the right to bring it in your local courts.`,
      },
      {
        kind: "p",
        text: ["Before going to court, please email ", contactLink, " so we can try to sort it out."],
      },
    ],
  },
  {
    id: "changes",
    title: "Changes to these terms",
    blocks: [
      {
        kind: "p",
        text: "We may update these terms. We change the date at the top when we do. If a change matters, we will tell you on the site or by email before it takes effect. If you keep using the service after that, the new terms apply. If you do not agree, cancel and stop using the service.",
      },
    ],
  },
  {
    id: "contact",
    title: "Contact",
    blocks: [
      {
        kind: "p",
        text: ["Email ", contactLink, "."],
      },
    ],
  },
];

export const TERMS_OF_SERVICE: LegalDocument = {
  path: "/terms",
  title: "Terms of Service",
  metaTitle: `Terms of Service | ${LEGAL_OPERATOR_NAME}`,
  description: `The rules for using ${LEGAL_OPERATOR_NAME}: the free career map, the ${PASS_PLAN_NAME} (${PASS_PRICE_LABEL}), the optional monthly plan, your content, public pages, and what AI output is and is not.`,
  lastUpdated: LEGAL_LAST_UPDATED,
  summary: [
    "You own what you submit. We use it only to run the service, and we show what you publish to the public.",
    `${PASS_PLAN_NAME} is ${PASS_PRICE_LABEL} for ${PASS_DURATION_DAYS} days, does not auto-renew, and includes a ${PASS_REFUND_DAYS}-day money-back guarantee on request. Earned verified badges remain verifiable forever and published portfolio sites remain live read-only after ${PASS_DURATION_DAYS} days.`,
    `The optional monthly plan (${PLAN_PRICE_LABEL}) includes a ${PLAN_TRIAL_DAYS}-day free trial and can be canceled any time under "${MANAGE_BILLING_LABEL}" in your dashboard.`,
    "Career maps and other AI output are suggestions, not job offers or hiring predictions, and they can be wrong.",
    "Only upload your own information, and do not try to get at anyone else's.",
    `${LEGAL_OPERATING_STATE} law applies. Questions go to our support email.`,
  ],
  sections,
};
