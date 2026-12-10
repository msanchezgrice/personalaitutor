import { crc32, inflateRawSync } from "node:zlib";
import { beforeEach, describe, expect, test } from "vitest";
import { createProject, resetStateForTests, type BriefContent, type ResumeContent } from "@aitutor/shared";
import { persistArtifactContent, resetArtifactContentStateForTests } from "@/lib/artifact-content-store";
import {
  briefDocument,
  buildDocxBuffer,
  buildDocxDocumentXml,
  buildPdfBuffer,
  resumeDocument,
} from "@/lib/artifact-documents";
import { GET as generatedGet } from "../../apps/web/app/generated/[...slug]/route";

/**
 * Downloadable résumé and brief files: the PDF wraps and paginates on US
 * Letter with a header, bold headings and hanging-indent bullets, and drops
 * nothing; the DOCX uses real heading and list styles with no paragraph cap.
 */

/** Reads a ZIP the way a word processor does: from the central directory, checking each part's size and CRC. */
function unzip(bytes: Buffer): Map<string, Buffer> {
  const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error("ZIP_END_RECORD_MISSING");
  const count = bytes.readUInt16LE(end + 10);
  const directorySize = bytes.readUInt32LE(end + 12);
  let cursor = bytes.readUInt32LE(end + 16);
  if (cursor + directorySize !== end) throw new Error("ZIP_DIRECTORY_MISPLACED");
  const parts = new Map<string, Buffer>();
  for (let index = 0; index < count; index += 1) {
    if (bytes.readUInt32LE(cursor) !== 0x02014b50) throw new Error("ZIP_DIRECTORY_ENTRY_BAD");
    const method = bytes.readUInt16LE(cursor + 10);
    const crc = bytes.readUInt32LE(cursor + 16);
    const packed = bytes.readUInt32LE(cursor + 20);
    const size = bytes.readUInt32LE(cursor + 24);
    const nameLength = bytes.readUInt16LE(cursor + 28);
    const extraLength = bytes.readUInt16LE(cursor + 30);
    const commentLength = bytes.readUInt16LE(cursor + 32);
    const local = bytes.readUInt32LE(cursor + 42);
    const name = bytes.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8");
    if (bytes.readUInt32LE(local) !== 0x04034b50) throw new Error(`ZIP_LOCAL_HEADER_BAD:${name}`);
    const localName = bytes.subarray(local + 30, local + 30 + bytes.readUInt16LE(local + 26)).toString("utf8");
    if (localName !== name) throw new Error(`ZIP_NAME_MISMATCH:${name}`);
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    const raw = bytes.subarray(start, start + packed);
    const data = method === 0 ? Buffer.from(raw) : method === 8 ? inflateRawSync(raw) : null;
    if (!data) throw new Error(`ZIP_METHOD_UNSUPPORTED:${name}`);
    if (data.length !== size) throw new Error(`ZIP_SIZE_MISMATCH:${name}`);
    if (crc32(data) !== crc) throw new Error(`ZIP_CRC_MISMATCH:${name}`);
    parts.set(name, data);
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return parts;
}

/** The first tag that is closed out of order or never closed, or null when the XML is balanced. */
function unbalancedTag(xml: string): string | null {
  const open: string[] = [];
  for (const match of xml.matchAll(/<(\/?)([A-Za-z_][\w:.-]*)((?:[^<>"']|"[^"]*"|'[^']*')*?)(\/?)>/g)) {
    const [, closing, name, , selfClosing] = match;
    if (selfClosing) continue;
    if (closing) {
      if (open.pop() !== name) return name;
    } else {
      open.push(name);
    }
  }
  return open.length ? open[open.length - 1] : null;
}

const LOREM = [
  "Rebuilt the refund queue so every ticket is sorted by policy before a person reads it",
  "cutting first-reply time for the four-person team and keeping a human check on each answer",
  "while documenting the prompts, the failure cases and the weekly review in a shared runbook",
  "that new hires now follow on their first day without asking for a walkthrough from the lead",
].join(", ");

function longResume(): ResumeContent {
  const bullets = Array.from({ length: 62 }, (_, index) =>
    index % 3 === 0 ? `Bullet ${index + 1}: ${LOREM} (item${index + 1}).` : `Bullet ${index + 1}: shipped workflow number ${index + 1} with review step${index + 1}.`,
  );
  return {
    fullName: "Jordan Alvarez-Whitfield",
    headline: "Support Operations Specialist | AI-assisted ticket triage",
    summary: `${LOREM}. ${LOREM}.`,
    experienceBullets: bullets,
    skills: ["Prompt design", "Zendesk", "Policy writing", "Quality review", "Spreadsheet automation"],
    aiProof: ["Refund Triage Copilot: drafts first replies for a person to check", `Runbook: ${LOREM}`],
  };
}

async function pdfInfo(bytes: Uint8Array) {
  // eslint-disable-next-line import/no-relative-packages -- unpdf is a dependency of apps/web only
  const { getDocumentProxy } = await import("../../apps/web/node_modules/unpdf/dist/index.mjs");
  const doc = await getDocumentProxy(new Uint8Array(bytes), { verbosity: 0 });
  let text = "";
  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
    const page = await doc.getPage(pageNumber);
    const content = await page.getTextContent();
    for (const item of content.items) {
      if (!("str" in item)) continue;
      text += item.str;
      text += item.hasEOL ? "\n" : " ";
    }
    text += "\n";
  }
  const pages = doc.numPages;
  const firstPage = await doc.getPage(1);
  const [, , width, height] = firstPage.view;
  await doc.cleanup?.();
  return { pages, text, width, height };
}

function words(value: string) {
  return value.split(/\s+/).filter(Boolean);
}

function wordCounts(value: string) {
  const counts = new Map<string, number>();
  for (const word of words(value)) counts.set(word, (counts.get(word) ?? 0) + 1);
  return counts;
}

function allResumeText(content: ResumeContent) {
  return [content.fullName, content.headline, content.summary, ...content.experienceBullets, ...content.skills, ...content.aiProof].join(" ");
}

beforeEach(() => {
  resetStateForTests();
  resetArtifactContentStateForTests();
});

describe("PDF writer", () => {
  test("a long résumé wraps onto several US Letter pages and keeps every word", async () => {
    const content = longResume();
    expect(content.experienceBullets.some((bullet) => bullet.length > 300)).toBe(true);
    const bytes = await buildPdfBuffer(resumeDocument(content));
    const info = await pdfInfo(bytes);
    expect(info.pages).toBeGreaterThan(1);
    expect(info.width).toBe(612);
    expect(info.height).toBe(792);

    // Every word of the input appears in the extracted text, as many times as it was written.
    const extracted = wordCounts(info.text);
    const missing: string[] = [];
    for (const [word, count] of wordCounts(allResumeText(content))) {
      const found = extracted.get(word) ?? 0;
      if (found < count) missing.push(`${word} x${count} (found ${found})`);
    }
    expect(missing).toEqual([]);
    // The end of the last bullet made it (nothing cut at 110 characters or 36 lines).
    expect(info.text).toContain("item61).");
    expect(info.text).toContain("Bullet 62: shipped workflow number 62");
    // Section headings are present.
    for (const heading of ["Summary", "Experience", "Skills"]) expect(info.text).toContain(heading);
  }, 30_000);

  test("characters outside the PDF font's set never break the file", async () => {
    const content: ResumeContent = {
      ...longResume(),
      experienceBullets: ["Moved intake → triage → reply in one flow", "Café rota ≥ 3 shifts — “quoted” and naïve", "Plain line"],
    };
    const info = await pdfInfo(await buildPdfBuffer(resumeDocument(content)));
    expect(info.text).toContain("Moved intake -> triage -> reply in one flow");
    expect(info.text).toContain("Café rota >= 3 shifts");
    expect(info.text).toContain("naïve");
  }, 30_000);

  test("letters typed as a base letter plus a combining accent keep the accent", async () => {
    const content: ResumeContent = { ...longResume(), fullName: "Jose\u0301 Nun\u0303ez", experienceBullets: ["Re\u0301sume\u0301 screening for 40 roles", "Plain line", "Third line"] };
    const info = await pdfInfo(await buildPdfBuffer(resumeDocument(content)));
    expect(info.text).toContain("Jos\u00e9 Nu\u00f1ez");
    expect(info.text).toContain("R\u00e9sum\u00e9 screening");
    expect(info.text).not.toContain("Jose?");
  }, 30_000);

  test("the résumé route serves a multi-page PDF for long content", async () => {
    const project = createProject({ userId: "user_test_0001", title: "GEN_ROUTE_LONG_PDF", description: "route test" });
    if (!project) throw new Error("TEST_PROJECT_CREATE_FAILED");
    const fileName = "resume_pdf-1.pdf";
    const url = `/generated/${project.slug}/${fileName}`;
    await persistArtifactContent({
      projectId: project.id,
      learnerProfileId: "user_test_0001",
      artifactUrl: url,
      kind: "resume_pdf",
      contentKind: "resume",
      model: "test",
      content: longResume(),
    });
    const response = await generatedGet(new Request(`http://localhost${url}`), { params: Promise.resolve({ slug: [project.slug, fileName] }) });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    const info = await pdfInfo(new Uint8Array(await response.arrayBuffer()));
    expect(info.pages).toBeGreaterThan(1);
    expect(info.text).toContain("Jordan Alvarez-Whitfield");
  }, 30_000);
});

describe("DOCX writer", () => {
  const brief: BriefContent = {
    title: "Refund Triage Copilot",
    summary: "A brief for the refund triage workflow.",
    sections: Array.from({ length: 6 }, (_, index) => ({
      heading: `Section ${index + 1}`,
      body: `Body of section ${index + 1}. ${LOREM}.`,
      bullets: Array.from({ length: 6 }, (__, bulletIndex) => `Point ${index + 1}.${bulletIndex + 1}`),
    })),
    nextSteps: ["Add a feedback button", "Review marks weekly"],
  };

  test("headings use heading styles, bullets are list paragraphs, and nothing is capped", () => {
    // 100+ paragraphs: far past the old 80-paragraph cap.
    const doc = briefDocument({ ...brief, sections: [...brief.sections, ...brief.sections, ...brief.sections] });
    expect(doc.length).toBeGreaterThan(80);
    const xml = buildDocxDocumentXml(doc);
    expect(xml.match(/<w:p>/g)?.length).toBe(doc.length);
    expect(xml).toContain('<w:pStyle w:val="Title"/>');
    expect(xml).toMatch(/<w:pStyle w:val="Heading1"\/><\/w:pPr><w:r><w:t xml:space="preserve">Section 1<\/w:t>/);
    expect(xml).toMatch(/<w:pStyle w:val="ListBullet"\/><w:numPr><w:ilvl w:val="0"\/><w:numId w:val="1"\/><\/w:numPr><\/w:pPr><w:r><w:t xml:space="preserve">Point 6\.6<\/w:t>/);
    expect(xml).toContain("Review marks weekly");
    expect(xml.match(/Point 6\.6/g)?.length).toBe(3);
  });

  test("the file is a readable ZIP: every part unpacks, matches its checksum and is balanced XML", () => {
    const parts = unzip(buildDocxBuffer(resumeDocument(longResume()), { title: "R&D <r\u00e9sum\u00e9>" }));
    const names = [...parts.keys()];
    for (const name of ["[Content_Types].xml", "_rels/.rels", "word/document.xml", "word/styles.xml", "word/numbering.xml", "word/_rels/document.xml.rels", "docProps/core.xml"]) {
      expect(names, name).toContain(name);
    }
    for (const [name, data] of parts) {
      const xml = data.toString("utf8");
      expect(xml.startsWith("<?xml"), name).toBe(true);
      expect(unbalancedTag(xml), name).toBeNull();
    }
    // Every part the package's own lists name is in the file.
    const contentTypes = parts.get("[Content_Types].xml")!.toString("utf8");
    for (const match of contentTypes.matchAll(/PartName="\/([^"]+)"/g)) expect(names, match[1]).toContain(match[1]);
    const rels = parts.get("word/_rels/document.xml.rels")!.toString("utf8");
    for (const match of rels.matchAll(/Target="([^"]+)"/g)) expect(names, match[1]).toContain(`word/${match[1]}`);
  });

  test("the package carries the styles and numbering parts it references", () => {
    const bytes = buildDocxBuffer(resumeDocument(longResume()));
    for (const part of ["word/styles.xml", "word/numbering.xml", "word/_rels/document.xml.rels", 'w:styleId="Heading1"', 'w:styleId="ListBullet"', "w:abstractNum"]) {
      expect(bytes.includes(Buffer.from(part)), part).toBe(true);
    }
    // Every bullet is present (62 of them).
    expect(bytes.includes(Buffer.from("Bullet 62: shipped workflow number 62"))).toBe(true);
    // XML-unsafe characters are escaped, and control characters are removed.
    const xml = buildDocxDocumentXml([{ type: "paragraph", text: "R&D <team>\u0007" }]);
    expect(xml).toContain("R&amp;D &lt;team&gt;");
    expect(xml).not.toContain("\u0007");
  });
});
