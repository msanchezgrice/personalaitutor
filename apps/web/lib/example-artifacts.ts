import type { ArtifactContentRecord, BriefContent, DeckContent, WebsiteContent } from "@aitutor/shared";

/**
 * Content for the outputs of the older example profile (/u/alex-chen-ai).
 * Alex Chen is fictional, so every file says "Example" and makes no claim of
 * real users, results or numbers (AGENTS.md honesty rules). Served by
 * app/generated/[...slug]/route.ts for /generated/demo/* when nothing is
 * stored for the URL. The PDF writer wraps and paginates (lib/artifact-documents.ts)
 * with a standard font, so text outside Latin-1 is written as its closest ASCII.
 */

const EXAMPLE_NOTE = "Example output for a fictional profile (Alex Chen). Not a real person or product.";

const websiteCopilot: WebsiteContent = {
  title: "Example: Customer Support Copilot",
  tagline:
    "An example project site for a fictional learner. It shows the kind of page a learner publishes after building a support assistant in the course.",
  heroCta: "Read the project brief",
  sections: [
    {
      heading: "What it does",
      body: "The copilot drafts a reply to each new support ticket, using the customer's history from the CRM, and sums up long ticket threads before a hand-off.",
      bullets: [
        "Drafts a first reply for an agent to edit and send",
        "Summarizes the ticket history in a few lines",
        "Flags tickets that look likely to escalate",
      ],
    },
    {
      heading: "How it was built",
      body: "Prompts were written against a set of sample tickets, then checked by hand. Every draft goes to a person before it is sent; nothing is sent automatically.",
      bullets: ["Prompt pack with examples per ticket type", "Review checklist for tone and accuracy"],
    },
    {
      heading: "How it is checked",
      body: "Escalation rules were tested on sample tickets with a known outcome. Drafts that cite account details are checked against the CRM before use.",
    },
    {
      heading: "What is next",
      body: "Add a feedback button so agents can mark a draft as useful or not, and review those marks each week.",
    },
  ],
  footerNote: EXAMPLE_NOTE,
};

const supportBrief: BriefContent = {
  title: "Example project brief: Customer Support Copilot",
  summary: "Example brief for a fictional learner. A copilot that drafts support replies for review.",
  sections: [
    {
      heading: "Problem",
      body: "Agents rewrite the same replies and reread long threads before every hand-off.",
      bullets: ["Repeated replies to common questions", "Slow hand-offs on long tickets"],
    },
    {
      heading: "Approach",
      body: "Draft a reply from CRM context; a person edits and sends it. Summarize threads.",
      bullets: ["No reply is sent without a person", "Escalation flags tested on sample tickets"],
    },
    {
      heading: "Checks",
      body: "Drafts are reviewed with a tone and accuracy checklist before use.",
    },
  ],
  nextSteps: ["Collect agent feedback on each draft", "Review flagged tickets weekly"],
};

const leadScraperDeck: DeckContent = {
  title: "Example: Lead Scraper Pro",
  subtitle: "Example deck for a fictional learner's lead collection workflow",
  slides: [
    {
      title: "The problem",
      bullets: ["Lists of local businesses are built by hand", "Duplicates and stale entries slip in"],
      speakerNotes: "Example deck. Alex Chen is a fictional learner used to show what a project deck looks like.",
    },
    {
      title: "The workflow",
      bullets: ["Collect public business listings for one area", "Map each listing to the same CSV columns", "Export one file for outreach"],
      speakerNotes: "Only public listings are used, and each source's terms are checked first.",
    },
    {
      title: "Checks before export",
      bullets: ["Remove duplicate businesses", "Flag rows with a missing website or phone", "Spot-check a sample by hand"],
      speakerNotes: "The checks run before every export, so the file can be reviewed before anyone uses it.",
    },
    {
      title: "Next steps",
      bullets: ["Add a qualification score column", "Record why each row was kept or dropped"],
      speakerNotes: "Next steps for the example project.",
    },
  ],
};

type ExampleArtifact = Pick<ArtifactContentRecord, "artifactUrl" | "kind" | "contentKind" | "content">;

const EXAMPLE_ARTIFACTS: readonly ExampleArtifact[] = [
  { artifactUrl: "/generated/demo/website-copilot.html", kind: "website", contentKind: "website", content: websiteCopilot },
  { artifactUrl: "/generated/demo/pdf-support-brief.pdf", kind: "pdf", contentKind: "brief", content: supportBrief },
  { artifactUrl: "/generated/demo/pptx-lead-scraper.pptx", kind: "pptx", contentKind: "deck", content: leadScraperDeck },
];

/** Stored-content shape for an example artifact URL, or null. */
export function exampleArtifactRecord(artifactUrl: string): ArtifactContentRecord | null {
  const entry = EXAMPLE_ARTIFACTS.find((item) => item.artifactUrl === artifactUrl);
  if (!entry) return null;
  return {
    id: `example:${entry.artifactUrl}`,
    projectId: "example",
    learnerProfileId: null,
    artifactUrl: entry.artifactUrl,
    kind: entry.kind,
    contentKind: entry.contentKind,
    content: entry.content,
    model: null,
    createdAt: "2026-12-09T00:00:00.000Z",
  };
}

export const EXAMPLE_ARTIFACT_URLS = EXAMPLE_ARTIFACTS.map((entry) => entry.artifactUrl);
