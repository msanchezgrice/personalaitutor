/**
 * Shared shapes and constants for the legal pages (/privacy, /terms).
 *
 * The operator is named in ONE place: LEGAL_OPERATOR_NAME. If a legal entity
 * name is needed later (for example "Example LLC, doing business as My AI
 * Skill Tutor"), change it here and both pages follow. Do not name any
 * individual person on these pages.
 */

export const LEGAL_OPERATOR_NAME = "My AI Skill Tutor";
export const LEGAL_CONTACT_EMAIL = "support@myaiskilltutor.com";
export const LEGAL_SITE_URL = "https://www.myaiskilltutor.com";
export const LEGAL_OPERATING_STATE = "Texas";
export const LEGAL_LAST_UPDATED = "November 26, 2026";
export const LEGAL_LAST_UPDATED_ISO = "2026-11-26";

/** A run of text with optional links (internal paths, mailto: or https:). */
export type LegalLink = { text: string; href: string };
export type LegalInline = string | Array<string | LegalLink>;

export type LegalBlock =
  | { kind: "p"; text: LegalInline }
  | { kind: "list"; items: LegalInline[] }
  | { kind: "h3"; text: string };

export type LegalSection = {
  /** Anchor id, used by the table of contents (`/privacy#career-map`). */
  id: string;
  title: string;
  blocks: LegalBlock[];
  /**
   * Marks a section whose details are still being settled. Rendered as a
   * normal section with a `data-editor-note` attribute; the note itself is
   * for editors and is never shown on the page.
   */
  editorNote?: string;
};

export type LegalDocument = {
  path: "/privacy" | "/terms";
  title: string;
  metaTitle: string;
  description: string;
  lastUpdated: string;
  /** "The short version": a few plain sentences at the top of the page. */
  summary: string[];
  sections: LegalSection[];
};

export const contactLink: LegalLink = { text: LEGAL_CONTACT_EMAIL, href: `mailto:${LEGAL_CONTACT_EMAIL}` };

/** Every bit of visible text in a document, for tests and search. */
export function legalDocumentText(doc: LegalDocument): string {
  const inline = (value: LegalInline) =>
    typeof value === "string" ? value : value.map((part) => (typeof part === "string" ? part : part.text)).join("");
  const parts: string[] = [doc.title, doc.description, doc.lastUpdated, ...doc.summary];
  for (const section of doc.sections) {
    parts.push(section.title);
    for (const block of section.blocks) {
      if (block.kind === "list") parts.push(...block.items.map(inline));
      else parts.push(inline(block.text));
    }
  }
  return parts.join("\n");
}
