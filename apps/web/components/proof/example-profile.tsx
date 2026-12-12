import { EXAMPLE_CAREER_MAP, describeCareerMapRole } from "@aitutor/shared";
import { careerMapPrimaryTitle } from "@/components/career-map/role-titles";
import type { ProofSitePageData } from "@/components/proof/site-page";
import type { SiteAccent, SiteStyle } from "@/lib/proof/site-style";
import { BRAND_NAME } from "@/lib/site";

/**
 * Static example profiles at /u/{handle}. Every person here is fictional and
 * every page says so. They render through the same ProofSitePage as real
 * learners, each in a different site style, so a visitor sees what a real
 * page can look like.
 *
 * Titles come from the career catalog through describeCareerMapRole, so they
 * are the posted titles a real map would show. No employer is named, and no
 * number reads as a market statistic. The before -> now mapping is private on
 * real pages, so the examples carry none.
 */

export const EXAMPLE_PROOF_SITE_HANDLE = "maya-ortiz";
export const DEMO_PROOF_SITE_HANDLE = "demo";

export const DEMO_PROOF_SITE_FOOTER =
  "This is a demo page. Jordan Ellis is a fictional person. Real pages can host a live tool a visitor can try and skill badges anyone can check.";

export function demoProofSiteData(): ProofSitePageData {
  return {
    handle: DEMO_PROOF_SITE_HANDLE,
    name: "Jordan Ellis",
    newTitle: "Operations Manager",
    tagline: "After seven years running stores, I built tools to decide which maintenance requests need attention first and which invoices need a closer look.",
    bio: "Try the tools below with sample data or your own numbers.",
    translations: [],
    contactEmail: null,
    linkedinUrl: null,
    built: [
      {
        title: "Ops triage and escalation playbook",
        description:
          "Turns raw maintenance and support logs into a ranked list of priorities with an estimated cost, and a runbook for the next shift. A person reviews each step.",
        href: "#live-project",
        flow: true,
        steps: [{ label: "Ops log" }, { label: "Weighted scoring" }, { label: "Human review and export", highlight: true }],
      },
    ],
  };
}

/** Footer line for an example page, using the existing "This is an example profile" wording. */
export function exampleFooterFor(name: string): string {
  return `This is an example profile. ${name} is a fictional person. A real page is written and published by its owner with ${BRAND_NAME}.`;
}

export const EXAMPLE_PROOF_SITE_FOOTER = exampleFooterFor("Maya Ortiz");



export type ExampleProfile = {
  handle: string;
  style: SiteStyle;
  accent: SiteAccent;
  /** Catalog title id; the shown title is its posted title. */
  titleId: string;
  /** Short line for the gallery card. */
  summary: string;
  data: () => ProofSitePageData;
};

function postedTitle(titleId: string, postedTitleHint?: string): string {
  const role = describeCareerMapRole({ titleId, postedTitle: postedTitleHint ?? null });
  if (!role) throw new Error(`Example profile title id is not in the catalog: ${titleId}`);
  return role.postedTitle;
}

export function exampleProofSiteData(): ProofSitePageData {
  const map = EXAMPLE_CAREER_MAP;
  // The posted title of her top match ("Product Marketing Manager"), read from the catalog.
  const newTitle = careerMapPrimaryTitle(map) ?? map.person.previousTitle;
  return {
    handle: EXAMPLE_PROOF_SITE_HANDLE,
    name: map.person.displayName ?? "Maya Ortiz",
    newTitle,
    tagline: "I plan game launches, write the emails players open and run the paid campaigns.",
    bio: "I spent seven years running game launches as a marketing manager. I write up each project here as I build it.",
    translations: [],
    contactEmail: "maya@example.com",
    linkedinUrl: null,
    built: [
      {
        title: "Launch-day agent workflow",
        description: "One launch brief goes in. Store copy, patch notes and three email drafts come out for me to review. Built in n8n with an approval step before anything is sent.",
        href: null,
        sample: {"title": "See a launch handoff", "lines": [{"label": "Launch brief", "text": "The Harbor update adds two-player co-op on Friday. The new map is still in testing."}, {"label": "Store listing", "text": "Bring a friend to Harbor this Friday. Start a two-player run from the main menu."}, {"label": "Review before release", "text": "Confirm the co-op menu label in the release build. Keep the unannounced map out of every draft."}]},
        steps: [],
      },
      {
        title: "Launch emails in our studio’s voice",
        description: "I tuned the assistant in context with emails I wrote. Here’s what changed in a draft about a new feature.",
        href: null,
        sample: {"title": "Compare two drafts", "lines": [{"label": "First draft", "text": "We’re excited to announce an exciting new way to play Harbor together!"}, {"label": "With my writing samples", "text": "Two seats in the boat. Friday, bring a friend to Harbor."}, {"label": "My edit", "text": "I kept the short opening and added where to start. Players can find co-op in the main menu."}]},
        steps: [],
      },
    ],
    skills: [
      { name: "Agent workflows with a review step", status: "checked" },
      { name: "Prompting for brand voice", status: "checked" },
    ],
    buildLog: [
      { date: "Week 3", title: "I turned our launch checklist into one agent workflow" },
      { date: "Week 2", title: "24 emails later, the model stopped saying “exciting”" },
      { date: "Week 1", title: "My studio closed. Here is the plan I'm following" },
    ],
    tools: ["n8n", "HubSpot", "Google Sheets"],
  };
}

export const EXAMPLE_PROFILES: readonly ExampleProfile[] = [
  {
    handle: EXAMPLE_PROOF_SITE_HANDLE,
    style: "studio",
    accent: "violet",
    titleId: "product-marketing-manager",
    summary: "Games marketing. Launch workflow and a writing assistant tuned with her own emails.",
    data: exampleProofSiteData,
  },
  {
    handle: "renee-alvarez",
    style: "ledger",
    accent: "red",
    titleId: "accounts-payable-specialist",
    summary: "Accounts payable. An invoice exception checker and a statement reconciliation sheet.",
    data: () => ({
      handle: "renee-alvarez",
      name: "Renee Alvarez",
      newTitle: postedTitle("accounts-payable-specialist"),
      tagline: "I key and code vendor invoices, match them to purchase orders and receipts, and run the weekly payment batch.",
      bio: "Most of my week used to go on chasing invoices that did not match. I built two small tools to find those faster, and I explain how they work below.",
      translations: [],
      contactEmail: "renee@example.com",
      linkedinUrl: null,
      built: [
        {
          title: "Invoice exception checker",
          description: "A spreadsheet that flags invoices whose price or quantity does not match the purchase order or the receipt, with a short note on each one for review.",
          href: null,
          sample: {"title": "Review an invoice exception", "lines": [{"label": "Purchase order 482", "text": "12 cartons ordered at $25 each. The receiving team signed for 10."}, {"label": "Invoice 761", "text": "The supplier billed $300. The receipt supports $250."}, {"label": "Exception note", "text": "Two cartons are missing from the receipt. Ask receiving to confirm the remaining $50 before approving the full amount."}]},
          steps: [],
        },
        {
          title: "Vendor statement reconciliation sheet",
          description: "Lines up a vendor statement against our ledger and lists the open items to chase, oldest first.",
          href: null,
          sample: {"title": "Open a reconciliation example", "lines": [{"label": "Statement", "text": "Invoice 418 for $240 and invoice 421 for $90 are still marked open."}, {"label": "Ledger", "text": "Invoice 418 was paid on May 7. Invoice 421 is awaiting a receipt."}, {"label": "Next actions", "text": "Send the vendor the reference for the $240 payment. Ask the warehouse for the receipt for invoice 421."}]},
          steps: [],
        },
      ],
      skills: [
        { name: "Three-way matching with a spreadsheet check", status: "checked" },
        { name: "Writing clear exception notes", status: "checked" },
      ],
      buildLog: [
        { date: "Week 3", title: "Writing the review note so a manager can sign off quickly" },
        { date: "Week 2", title: "The three mismatches that came up most" },
        { date: "Week 1", title: "Why I started checking invoices with a formula" },
      ],
      tools: ["Excel", "Google Sheets", "ChatGPT"],
    }),
  },
  {
    handle: "marcus-bell",
    style: "signal",
    accent: "blue",
    titleId: "customer-support-specialist",
    summary: "Customer support. A reply library and a call note summarizer.",
    data: () => ({
      handle: "marcus-bell",
      name: "Marcus Bell",
      newTitle: postedTitle("customer-support-specialist", "Customer Support Specialist"),
      tagline: "I answer customer questions by phone, chat and email, and I fix the problem on the first contact when I can.",
      bio: "I took calls for five years. Now I am building the tools I wished I had on the phones, and I post what I learn.",
      translations: [],
      contactEmail: "marcus@example.com",
      linkedinUrl: null,
      built: [
        {
          title: "Reply library for common questions",
          description: "Replies to the questions I heard most, drafted with an AI assistant from my call notes and then edited by hand. Each one has a chat version and an email version.",
          href: null,
          sample: {"title": "Read the reply pair", "lines": [{"label": "Customer", "text": "I changed my shipping address. Will the package go there?"}, {"label": "Chat", "text": "A profile change only affects future orders. Let me check whether your package has left the warehouse."}, {"label": "Email", "text": "Thanks for the heads-up. I’ve asked the warehouse to check this order. I’ll confirm the address before we make any changes."}]},
          steps: [],
        },
        {
          title: "Call note summarizer",
          description: "Turns rough call notes into a short ticket summary with the next step and who owns it.",
          href: null,
          sample: {"title": "Read the ticket handoff", "lines": [{"label": "Call notes", "text": "Two boxes ordered. One arrived. Customer leaves town Thursday. No tracking number on the second box."}, {"label": "Ticket", "text": "One of two cartons is missing. The customer needs an update before Thursday."}, {"label": "Owner and next step", "text": "Marcus will check the second shipment with dispatch and call back Wednesday. No replacement promised."}]},
          steps: [],
        },
      ],
      skills: [
        { name: "Writing help-desk replies with an AI assistant", status: "checked" },
        { name: "Summarizing tickets for handoff", status: "checked" },
      ],
      buildLog: [
        { date: "Week 2", title: "Teaching the summarizer to name the next step" },
        { date: "Week 1", title: "The questions I answered every single day" },
      ],
      tools: ["Zendesk", "ChatGPT", "Google Docs"],
    }),
  },
  {
    handle: "dana-kowalski",
    style: "grid",
    accent: "amber",
    titleId: "maintenance-technician",
    summary: "Plant maintenance. A preventive maintenance checklist builder.",
    data: () => ({
      handle: "dana-kowalski",
      name: "Dana Kowalski",
      newTitle: postedTitle("maintenance-technician"),
      tagline: "I keep packaging lines running: weekly preventive maintenance, troubleshooting breakdowns and logging every job.",
      bio: "I have always kept good notes. I am turning them into tools the next shift can use.",
      translations: [],
      contactEmail: "dana@example.com",
      linkedinUrl: null,
      built: [
        {
          title: "Preventive maintenance checklist builder",
          description: "Turns a machine manual into a weekly checklist with the parts and tools each task needs. I check every step against the manual before it goes on the route.",
          href: null,
          sample: {"title": "Review a sample checklist", "lines": [{"label": "Weekly route", "text": "Packaging line 3 · Label printer. Reference the current operator manual and the site’s approved service procedure."}, {"label": "Review flag", "text": "The draft called for a weekly part change. The manual specifies an inspection only. I removed the replacement step."}, {"label": "Sign-off", "text": "Record the manual revision, the inspection result and the name of the technician who reviewed it."}]},
          steps: [],
        },
      ],
      skills: [
        { name: "Reading manuals into checklists with an AI assistant", status: "checked" },
        { name: "Logging work orders in a maintenance system", status: "checked" },
      ],
      buildLog: [
        { date: "Week 3", title: "What the checklist got wrong, and how I caught it" },
        { date: "Week 2", title: "Turning a forty-page manual into one page" },
        { date: "Week 1", title: "Why I started with the weekly route" },
      ],
      tools: ["Fiix", "Excel", "Claude"],
    }),
  },
];

export const EXAMPLE_PROFILE_HANDLES: readonly string[] = EXAMPLE_PROFILES.map((profile) => profile.handle);

export function findExampleProfile(handle: string): ExampleProfile | null {
  return EXAMPLE_PROFILES.find((profile) => profile.handle === handle) ?? null;
}
