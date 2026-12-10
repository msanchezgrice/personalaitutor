import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { BriefContent, DeckContent, ResumeContent } from "@aitutor/shared";

/**
 * Downloadable document writers for generated artifacts (résumé, project
 * brief, deck outline). Content is first turned into a small block model
 * (title, subtitle, headings, paragraphs, bullets) and then written as:
 *  - PDF (pdf-lib, standard Helvetica): US Letter, real font metrics for
 *    wrapping, as many pages as the content needs, bold headings and
 *    hanging-indent bullets. Nothing is cut.
 *  - DOCX: Title/Subtitle/Heading1 styles and bulleted list paragraphs
 *    (numbering part), no paragraph cap.
 *  - plain text.
 */

export type DocBlock =
  | { type: "title"; text: string }
  | { type: "subtitle"; text: string }
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "bullet"; text: string };

const clean = (value: string | null | undefined) => String(value ?? "").replace(/\s+/g, " ").trim();

function pushParagraph(blocks: DocBlock[], text: string | null | undefined) {
  const value = clean(text);
  if (value) blocks.push({ type: "paragraph", text: value });
}

function pushBullets(blocks: DocBlock[], items: Array<string | null | undefined> | undefined) {
  for (const item of items ?? []) {
    const value = clean(item);
    if (value) blocks.push({ type: "bullet", text: value });
  }
}

export function resumeDocument(content: ResumeContent): DocBlock[] {
  const blocks: DocBlock[] = [{ type: "title", text: clean(content.fullName) }];
  if (clean(content.headline)) blocks.push({ type: "subtitle", text: clean(content.headline) });
  blocks.push({ type: "heading", text: "Summary" });
  pushParagraph(blocks, content.summary);
  blocks.push({ type: "heading", text: "Experience highlights" });
  pushBullets(blocks, content.experienceBullets);
  const skills = (content.skills ?? []).map(clean).filter(Boolean);
  if (skills.length) {
    blocks.push({ type: "heading", text: "Skills" });
    pushParagraph(blocks, skills.join(" · "));
  }
  if (content.aiProof?.length) {
    blocks.push({ type: "heading", text: "AI proof of work" });
    pushBullets(blocks, content.aiProof);
  }
  return blocks;
}

export function briefDocument(content: BriefContent): DocBlock[] {
  const blocks: DocBlock[] = [{ type: "title", text: clean(content.title) }];
  pushParagraph(blocks, content.summary);
  for (const section of content.sections ?? []) {
    blocks.push({ type: "heading", text: clean(section.heading) });
    pushParagraph(blocks, section.body);
    pushBullets(blocks, section.bullets);
  }
  if (content.nextSteps?.length) {
    blocks.push({ type: "heading", text: "Next steps" });
    pushBullets(blocks, content.nextSteps);
  }
  return blocks;
}

export function deckDocument(content: DeckContent): DocBlock[] {
  const blocks: DocBlock[] = [{ type: "title", text: clean(content.title) }];
  if (clean(content.subtitle)) blocks.push({ type: "subtitle", text: clean(content.subtitle) });
  content.slides.forEach((slide, index) => {
    blocks.push({ type: "heading", text: `Slide ${index + 1}: ${clean(slide.title)}` });
    pushBullets(blocks, slide.bullets);
    if (clean(slide.speakerNotes)) pushParagraph(blocks, `Speaker notes: ${slide.speakerNotes}`);
  });
  return blocks;
}

/** Plain text: headings in capitals, bullets as "- ". */
export function documentToText(blocks: DocBlock[]): string {
  const lines: string[] = [];
  blocks.forEach((block, index) => {
    switch (block.type) {
      case "title":
      case "subtitle":
        lines.push(block.text);
        break;
      case "heading":
        if (index > 0) lines.push("");
        lines.push(block.text.toUpperCase());
        break;
      case "paragraph":
        lines.push(block.text);
        break;
      case "bullet":
        lines.push(`- ${block.text}`);
        break;
    }
  });
  return lines.join("\n");
}

// --- PDF ------------------------------------------------------------------------

const PAGE_WIDTH = 612; // US Letter, points
const PAGE_HEIGHT = 792;
const MARGIN_X = 60;
const MARGIN_TOP = 58;
const MARGIN_BOTTOM = 64;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
const BULLET_INDENT = 16;

const INK = rgb(0.09, 0.11, 0.16);
const MUTED = rgb(0.33, 0.38, 0.45);
const ACCENT = rgb(0.02, 0.37, 0.27);
const RULE = rgb(0.82, 0.85, 0.84);

type PdfStyle = { font: "regular" | "bold"; size: number; lineHeight: number; before: number; after: number; color: ReturnType<typeof rgb> };

const PDF_STYLES: Record<DocBlock["type"], PdfStyle> = {
  title: { font: "bold", size: 22, lineHeight: 26, before: 0, after: 4, color: INK },
  subtitle: { font: "regular", size: 12, lineHeight: 16, before: 0, after: 4, color: MUTED },
  heading: { font: "bold", size: 11.5, lineHeight: 15, before: 16, after: 5, color: ACCENT },
  paragraph: { font: "regular", size: 10.5, lineHeight: 14.5, before: 0, after: 6, color: INK },
  bullet: { font: "regular", size: 10.5, lineHeight: 14.5, before: 0, after: 3, color: INK },
};

/** Common characters outside the standard fonts' WinAnsi set, written as their closest ASCII. */
const PDF_REPLACEMENTS: Record<string, string> = {
  "→": "->",
  "←": "<-",
  "↔": "<->",
  "⇒": "=>",
  "≥": ">=",
  "≤": "<=",
  "≠": "!=",
  "≈": "~",
  "−": "-",
  "‐": "-",
  "‑": "-",
  "‒": "-",
  "✓": "v",
  "✔": "v",
  "✗": "x",
  "★": "*",
  "▪": "•",
  "◦": "•",
  "‣": "•",
  " ": " ",
  " ": " ",
  " ": " ",
  "\t": " ",
};

/**
 * Makes text writable with a standard font: known symbols become ASCII,
 * accented letters the font lacks lose the accent, zero-width characters go,
 * and anything else becomes "?" so the file always renders.
 */
function pdfSafeText(value: string, supported: Set<number>): string {
  let out = "";
  // Composed form first: a letter typed as "e" + a combining accent is one character the font has.
  for (const char of value.normalize("NFC").replace(/[​-‍⁠﻿]/g, "")) {
    const code = char.codePointAt(0) ?? 0;
    if (supported.has(code)) {
      out += char;
      continue;
    }
    const replacement = PDF_REPLACEMENTS[char];
    if (replacement !== undefined) {
      out += replacement;
      continue;
    }
    const stripped = char.normalize("NFKD").replace(/[̀-ͯ]/g, "");
    out += stripped && [...stripped].every((part) => supported.has(part.codePointAt(0) ?? 0)) ? stripped : "?";
  }
  return out;
}

/** Splits a word that is wider than the line into pieces that fit. */
function breakLongWord(word: string, font: PDFFont, size: number, width: number): string[] {
  const pieces: string[] = [];
  let current = "";
  for (const char of word) {
    if (current && font.widthOfTextAtSize(current + char, size) > width) {
      pieces.push(current);
      current = char;
    } else {
      current += char;
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

/** Greedy word wrap using the font's real glyph widths. */
export function wrapText(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const rawWord of text.split(" ").filter(Boolean)) {
    const pieces = font.widthOfTextAtSize(rawWord, size) > width ? breakLongWord(rawWord, font, size, width) : [rawWord];
    for (const word of pieces) {
      const candidate = line ? `${line} ${word}` : word;
      if (!line || font.widthOfTextAtSize(candidate, size) <= width) {
        line = candidate;
      } else {
        lines.push(line);
        line = word;
      }
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

export async function buildPdfBuffer(blocks: DocBlock[], options: { title?: string } = {}): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
  };
  const supported = new Set(fonts.regular.getCharacterSet());
  const docTitle = clean(options.title) || blocks.find((block) => block.type === "title")?.text || "Document";
  pdf.setTitle(pdfSafeText(docTitle, supported));
  pdf.setCreator("My AI Skill Tutor");
  pdf.setProducer("My AI Skill Tutor");

  let page: PDFPage = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN_TOP;
  const newPage = () => {
    page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - MARGIN_TOP;
  };
  const atTop = () => y === PAGE_HEIGHT - MARGIN_TOP;

  blocks.forEach((block, index) => {
    const style = PDF_STYLES[block.type];
    const font = fonts[style.font];
    const indent = block.type === "bullet" ? BULLET_INDENT : 0;
    const lines = wrapText(pdfSafeText(block.text, supported), font, style.size, CONTENT_WIDTH - indent);

    // A heading keeps at least its first line plus two lines of what follows on the same page.
    const next = blocks[index + 1];
    const keepWith = block.type === "heading" && next ? PDF_STYLES[next.type].lineHeight * 2 : 0;
    const before = atTop() ? 0 : style.before;
    if (y - before - style.lineHeight - keepWith < MARGIN_BOTTOM) newPage();
    else y -= before;

    lines.forEach((line, lineIndex) => {
      if (y - style.lineHeight < MARGIN_BOTTOM) newPage();
      y -= style.lineHeight;
      const baseline = y + (style.lineHeight - style.size) / 2 + 1;
      if (block.type === "bullet" && lineIndex === 0) {
        page.drawText("•", { x: MARGIN_X + 3, y: baseline, size: style.size, font: fonts.regular, color: style.color });
      }
      page.drawText(line, { x: MARGIN_X + indent, y: baseline, size: style.size, font, color: style.color });
    });
    y -= style.after;

    // A rule under the header (title and subtitle).
    const isHeaderEnd = (block.type === "title" || block.type === "subtitle") && next?.type !== "subtitle";
    if (isHeaderEnd) {
      y -= 4;
      page.drawLine({ start: { x: MARGIN_X, y }, end: { x: PAGE_WIDTH - MARGIN_X, y }, thickness: 0.75, color: RULE });
      y -= 6;
    }
  });

  const pages = pdf.getPages();
  if (pages.length > 1) {
    pages.forEach((entry, index) => {
      const label = `Page ${index + 1} of ${pages.length}`;
      const size = 8.5;
      const width = fonts.regular.widthOfTextAtSize(label, size);
      entry.drawText(label, { x: (PAGE_WIDTH - width) / 2, y: MARGIN_BOTTOM / 2 - 4, size, font: fonts.regular, color: MUTED });
    });
  }

  return Buffer.from(await pdf.save());
}

// --- DOCX -----------------------------------------------------------------------

/** Escapes XML and drops characters XML 1.0 does not allow. */
export function escapeXml(value: string) {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const DOCX_STYLE: Record<DocBlock["type"], string> = {
  title: "Title",
  subtitle: "Subtitle",
  heading: "Heading1",
  paragraph: "Normal",
  bullet: "ListBullet",
};

function docxParagraph(block: DocBlock) {
  const style = DOCX_STYLE[block.type];
  const numbering = block.type === "bullet" ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : "";
  return `<w:p><w:pPr><w:pStyle w:val="${style}"/>${numbering}</w:pPr><w:r><w:t xml:space="preserve">${escapeXml(block.text)}</w:t></w:r></w:p>`;
}

export function buildDocxDocumentXml(blocks: DocBlock[]) {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    "<w:body>",
    blocks.map(docxParagraph).join(""),
    '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1152" w:right="1224" w:bottom="1152" w:left="1224" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>',
    "</w:body>",
    "</w:document>",
  ].join("");
}

const FONT = '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/>';

const STYLES_XML = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
  `<w:docDefaults><w:rPrDefault><w:rPr>${FONT}<w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault>`,
  '<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>',
  '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:rPr><w:color w:val="1F2937"/></w:rPr></w:style>',
  '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="40"/></w:pPr><w:rPr><w:b/><w:bCs/><w:color w:val="111827"/><w:sz w:val="44"/><w:szCs w:val="44"/></w:rPr></w:style>',
  '<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="6" w:color="D1D5DB"/></w:pBdr><w:spacing w:after="200"/></w:pPr><w:rPr><w:color w:val="4B5563"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>',
  '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="280" w:after="80"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:bCs/><w:color w:val="065F46"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>',
  '<w:style w:type="paragraph" w:styleId="ListBullet"><w:name w:val="List Bullet"/><w:basedOn w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr><w:spacing w:after="60"/><w:ind w:left="360" w:hanging="360"/></w:pPr></w:style>',
  "</w:styles>",
].join("");

const NUMBERING_XML = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
  '<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/>',
  '<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="360"/></w:pPr><w:rPr>',
  FONT,
  "</w:rPr></w:lvl></w:abstractNum>",
  '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>',
  "</w:numbering>",
].join("");

export function buildDocxBuffer(blocks: DocBlock[], options: { title?: string } = {}) {
  const title = clean(options.title) || blocks.find((block) => block.type === "title")?.text || "Document";
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

  const contentTypes = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>',
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>',
    '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>',
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>',
    "</Types>",
  ].join("");

  const rootRels = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>',
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>',
    "</Relationships>",
  ].join("");

  const documentRels = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>',
    "</Relationships>",
  ].join("");

  const coreXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
    `<dc:title>${escapeXml(title)}</dc:title>`,
    `<dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created>`,
    `<dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified>`,
    "</cp:coreProperties>",
  ].join("");

  return buildZip([
    { name: "[Content_Types].xml", data: Buffer.from(contentTypes, "utf8") },
    { name: "_rels/.rels", data: Buffer.from(rootRels, "utf8") },
    { name: "word/document.xml", data: Buffer.from(buildDocxDocumentXml(blocks), "utf8") },
    { name: "word/_rels/document.xml.rels", data: Buffer.from(documentRels, "utf8") },
    { name: "word/styles.xml", data: Buffer.from(STYLES_XML, "utf8") },
    { name: "word/numbering.xml", data: Buffer.from(NUMBERING_XML, "utf8") },
    { name: "docProps/core.xml", data: Buffer.from(coreXml, "utf8") },
  ]);
}

// --- ZIP (stored, no compression) ---------------------------------------------------

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let value = i;
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) !== 0 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[i] = value >>> 0;
  }
  return table;
})();

function crc32(buffer: Buffer) {
  let value = 0xffffffff;
  for (const byte of buffer) {
    value = CRC32_TABLE[(value ^ byte) & 0xff] ^ (value >>> 8);
  }
  return (value ^ 0xffffffff) >>> 0;
}

function dosDateTime(input: Date) {
  const year = Math.max(1980, input.getUTCFullYear());
  const dosDate = ((year - 1980) << 9) | ((input.getUTCMonth() + 1) << 5) | input.getUTCDate();
  const dosTime = (input.getUTCHours() << 11) | (input.getUTCMinutes() << 5) | Math.floor(input.getUTCSeconds() / 2);
  return { dosDate: dosDate & 0xffff, dosTime: dosTime & 0xffff };
}

/** A ZIP archive with stored (uncompressed) entries, as Office packages accept. */
export function buildZip(entries: Array<{ name: string; data: Buffer }>) {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let cursor = 0;
  const now = dosDateTime(new Date());

  for (const entry of entries) {
    const nameBuffer = Buffer.from(entry.name.replace(/\\/g, "/"), "utf8");
    const data = entry.data;
    const checksum = crc32(data);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(now.dosTime, 10);
    localHeader.writeUInt16LE(now.dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuffer.length, 26);
    localHeader.writeUInt16LE(0, 28);
    localParts.push(localHeader, nameBuffer, data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(now.dosTime, 12);
    centralHeader.writeUInt16LE(now.dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuffer.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(cursor, 42);
    centralParts.push(centralHeader, nameBuffer);

    cursor += localHeader.length + nameBuffer.length + data.length;
  }

  const centralDirectorySize = centralParts.reduce((sum, chunk) => sum + chunk.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectorySize, 12);
  end.writeUInt32LE(cursor, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, end]);
}
