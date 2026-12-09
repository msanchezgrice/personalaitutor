/**
 * A pre-training check for obviously sensitive text in writing samples:
 * email addresses, phone numbers, long digit runs (account, card or ID
 * numbers) and confidentiality markers ("confidential", "internal only",
 * "NDA" and the like). Pure (no server-only): the lab page runs it when it
 * renders, and POST /api/model-lab/runs runs it again before training.
 *
 * It is a pattern check, not a guarantee. It finds the obvious cases so the
 * learner can edit them out; it does not find names, client names or
 * anything that only reads as confidential in context. Findings carry a
 * masked example (never the full address or number), so the response does
 * not repeat what it warns about.
 */

export type SensitiveKind = "email" | "phone" | "long_number" | "marker";

export type SensitiveItem = {
  kind: SensitiveKind;
  /** What was found, for people: "Email address", "Marked “confidential”". */
  label: string;
  /** Masked example of the first match: "j•••@acme.com", "•••• 4567", "internal only". */
  example: string;
  count: number;
};

export type SensitiveSampleFinding = {
  /** 1-based position of the sample in the voice model's list. */
  sampleNumber: number;
  /** The sample's title or first line, shortened. */
  samplePreview: string;
  items: SensitiveItem[];
};

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/gi;
// Formatted like a phone number: optional +country code, then 2-4 / 3-4 / 3-4 digit groups with separators.
const PHONE = /(?<![\w+])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\d{2,4}[\s.-])\d{3,4}[\s.-]\d{3,4}(?![\w])/g;
// Account, card or ID numbers: nine or more digits in a row; a card number in
// groups (4-4-4-x or 4-6-5); a US social security number (3-2-4). A number
// followed by a decimal part ("1234567890.50") is an amount, not an account.
const LONG_NUMBER =
  /(?<![\w.,-])(?:\d{9,}|\d{4}(?:[ -]\d{4}){2}[ -]\d{1,7}|\d{4}[ -]\d{6}[ -]\d{5}|\d{3}-\d{2}-\d{4})(?!\w|[.,]\d|-\d)/g;

const MARKERS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bconfidential(?:ity)?\b/gi, label: "Marked “confidential”" },
  { pattern: /\binternal[\s-]+(?:use[\s-]+)?only\b/gi, label: "Marked “internal only”" },
  { pattern: /\bNDA\b|\bnon[\s-]?disclosure\b/gi, label: "Mentions an NDA" },
  { pattern: /\b(?:do\s+not|don['’]t)\s+(?:share|distribute|forward)\b|\bnot\s+for\s+(?:distribution|external\s+use)\b/gi, label: "Says not to share it" },
  { pattern: /\btrade\s+secrets?\b/gi, label: "Mentions a trade secret" },
  { pattern: /\battorney[\s-]+client\s+privileged?\b|\blegally\s+privileged\b/gi, label: "Marked as legally privileged" },
];

function digitsOf(value: string): string {
  return value.replace(/\D/g, "");
}

function maskEmail(value: string): string {
  const [local, domain] = value.split("@");
  return `${(local ?? "").slice(0, 1)}•••@${domain ?? ""}`;
}

function maskDigits(value: string): string {
  return `•••• ${digitsOf(value).slice(-4)}`;
}

type Span = { start: number; end: number };

function overlaps(spans: Span[], start: number, end: number): boolean {
  return spans.some((span) => start < span.end && end > span.start);
}

/** The same text with every address and number the check finds masked. */
export function maskSensitiveText(text: string): string {
  return text
    .replace(EMAIL, (match) => maskEmail(match))
    .replace(LONG_NUMBER, (match) => maskDigits(match))
    .replace(PHONE, (match) => {
      const digits = digitsOf(match).length;
      return digits >= 9 && digits <= 15 ? maskDigits(match) : match;
    });
}

function preview(text: string, max = 60): string {
  const first = maskSensitiveText(text).split("\n").find((line) => line.trim().length > 0)?.trim() ?? "";
  return first.length > max ? `${first.slice(0, max - 1).trimEnd()}…` : first;
}

/** Everything the check finds in one piece of text, grouped by what it is. */
export function scanSensitiveText(text: string): SensitiveItem[] {
  const items: SensitiveItem[] = [];
  const taken: Span[] = [];

  const emails = [...text.matchAll(EMAIL)];
  for (const match of emails) taken.push({ start: match.index ?? 0, end: (match.index ?? 0) + match[0].length });
  if (emails.length) items.push({ kind: "email", label: "Email address", example: maskEmail(emails[0]![0]), count: emails.length });

  const numbers = [...text.matchAll(LONG_NUMBER)].filter((match) => {
    const start = match.index ?? 0;
    return !overlaps(taken, start, start + match[0].length);
  });
  for (const match of numbers) taken.push({ start: match.index ?? 0, end: (match.index ?? 0) + match[0].length });
  if (numbers.length) {
    items.push({
      kind: "long_number",
      label: "Long number (an account, card, ID or phone number?)",
      example: maskDigits(numbers[0]![0]),
      count: numbers.length,
    });
  }

  const phones = [...text.matchAll(PHONE)].filter((match) => {
    const start = match.index ?? 0;
    const digits = digitsOf(match[0]).length;
    return digits >= 9 && digits <= 15 && !overlaps(taken, start, start + match[0].length);
  });
  for (const match of phones) taken.push({ start: match.index ?? 0, end: (match.index ?? 0) + match[0].length });
  if (phones.length) items.push({ kind: "phone", label: "Phone number", example: maskDigits(phones[0]![0]), count: phones.length });

  for (const marker of MARKERS) {
    const found = [...text.matchAll(marker.pattern)];
    if (found.length) {
      items.push({ kind: "marker", label: marker.label, example: found[0]![0].replace(/\s+/g, " ").toLowerCase(), count: found.length });
    }
  }
  return items;
}

/** One finding per sample that has anything; samples are numbered from 1 in the order given. */
export function scanSamplesForSensitive(samples: Array<{ content: string; title?: string | null }>): SensitiveSampleFinding[] {
  const findings: SensitiveSampleFinding[] = [];
  samples.forEach((sample, index) => {
    const items = scanSensitiveText(sample.content);
    if (items.length === 0) return;
    const title = sample.title?.trim() ?? "";
    findings.push({
      sampleNumber: index + 1,
      samplePreview: (title ? maskSensitiveText(title).slice(0, 60) : "") || preview(sample.content),
      items,
    });
  });
  return findings;
}

/** "Sample 3: Email address (j•••@acme.com), Marked “confidential”" for lists and logs-free summaries. */
export function describeSensitiveFinding(finding: SensitiveSampleFinding): string {
  const parts = finding.items.map((item) => (item.kind === "marker" ? item.label : `${item.label} (${item.example})`));
  return `Sample ${finding.sampleNumber}: ${parts.join(", ")}`;
}
