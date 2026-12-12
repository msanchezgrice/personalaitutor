import { runtimeFindProjectBySlug } from "@/lib/runtime";
import { getArtifactContentByUrl } from "@/lib/artifact-content-store";
import { exampleArtifactRecord } from "@/lib/example-artifacts";
import {
  briefDocument,
  buildDocxBuffer,
  buildPdfBuffer,
  buildZip,
  deckDocument,
  documentToText,
  escapeXml,
  resumeDocument,
  type DocBlock,
} from "@/lib/artifact-documents";
import type {
  ArtifactContentRecord,
  BriefContent,
  DeckContent,
  ResumeContent,
  WebsiteContent,
} from "@aitutor/shared";

type ArtifactDescriptor = {
  projectSlug: string;
  title: string;
  description: string;
  kindLabel: string;
  generatedAtIso: string;
};

type PptxSlide = {
  title: string;
  bullets: string[];
  notes?: string | null;
};

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizePart(part: string) {
  const trimmed = part.trim();
  if (!trimmed || trimmed === "." || trimmed === "..") return null;
  return trimmed.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 120);
}

function extFromName(name: string) {
  const ext = name.split(".").pop()?.toLowerCase()?.trim();
  return ext || null;
}

function kindLabelFromName(fileName: string) {
  const raw = fileName.split(".")[0]?.split("-")[0]?.toLowerCase().trim();
  switch (raw) {
    case "website":
      return "Website";
    case "pptx":
      return "Presentation Outline";
    case "pdf":
      return "Project Brief";
    case "resume_docx":
      return "Resume (DOCX)";
    case "resume_pdf":
      return "Resume (PDF)";
    default:
      return "Artifact";
  }
}

async function resolveDescriptor(parts: string[], fileName: string): Promise<ArtifactDescriptor | null> {
  const projectSlug = parts[0];
  const generatedAtIso = new Date().toISOString();

  if (projectSlug === "demo") {
    return {
      projectSlug,
      title: "Example artifact",
      description: "An example file from a fictional profile. Real learners' files show the work they generated.",
      kindLabel: kindLabelFromName(fileName),
      generatedAtIso,
    };
  }

  const project = await runtimeFindProjectBySlug(projectSlug).catch(() => null);
  if (!project) return null;

  return {
    projectSlug: project.slug,
    title: project.title,
    description: project.description || "Generated project artifact.",
    kindLabel: kindLabelFromName(fileName),
    generatedAtIso,
  };
}

function descriptorLines(descriptor: ArtifactDescriptor) {
  return [
    descriptor.title,
    `Project: ${descriptor.projectSlug}`,
    `Artifact Type: ${descriptor.kindLabel}`,
    `Generated: ${descriptor.generatedAtIso}`,
    "",
    descriptor.description,
  ];
}

function descriptorDocument(descriptor: ArtifactDescriptor): DocBlock[] {
  return [
    { type: "title", text: descriptor.title },
    { type: "paragraph", text: `Project: ${descriptor.projectSlug}` },
    { type: "paragraph", text: `Artifact type: ${descriptor.kindLabel}` },
    { type: "paragraph", text: `Generated: ${descriptor.generatedAtIso}` },
    { type: "paragraph", text: descriptor.description },
  ];
}

function buildSlideXml(slide: PptxSlide) {
  const titleParagraph = [
    "<a:p>",
    '<a:r><a:rPr lang="en-US" sz="3600" b="1"/><a:t>',
    escapeXml(slide.title || "Generated Artifact"),
    "</a:t></a:r>",
    '<a:endParaRPr lang="en-US" sz="3600"/>',
    "</a:p>",
  ].join("");

  const bulletLines = slide.bullets.map((line) => line.trim()).filter(Boolean);
  const bulletParagraphs = bulletLines.length
    ? bulletLines
      .map((line) => [
        '<a:p><a:pPr marL="342900" indent="-171450"><a:buChar char="-"/></a:pPr>',
        '<a:r><a:rPr lang="en-US" sz="2000"/><a:t>',
        escapeXml(line),
        "</a:t></a:r>",
        '<a:endParaRPr lang="en-US" sz="2000"/></a:p>',
      ].join(""))
      .join("")
    : '<a:p><a:r><a:rPr lang="en-US" sz="2000"/><a:t>Generated presentation content.</a:t></a:r><a:endParaRPr lang="en-US" sz="2000"/></a:p>';

  const notesParagraph = slide.notes?.trim()
    ? [
        '<a:p><a:r><a:rPr lang="en-US" sz="1400" i="1"/><a:t>',
        escapeXml(`Speaker notes: ${slide.notes.trim()}`),
        "</a:t></a:r>",
        '<a:endParaRPr lang="en-US" sz="1400"/></a:p>',
      ].join("")
    : "";

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">',
    "<p:cSld><p:spTree>",
    '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>',
    '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>',
    '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>',
    '<a:xfrm><a:off x="457200" y="274320"/><a:ext cx="8229600" cy="1143000"/></a:xfrm>',
    "</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>",
    titleParagraph,
    "</p:txBody></p:sp>",
    '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Body"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>',
    '<a:xfrm><a:off x="457200" y="1714500"/><a:ext cx="8229600" cy="4381500"/></a:xfrm>',
    "</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>",
    bulletParagraphs,
    notesParagraph,
    "</p:txBody></p:sp>",
    "</p:spTree></p:cSld>",
    "<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>",
    "</p:sld>",
  ].join("");
}

function buildPptxBuffer(slides: PptxSlide[]) {
  const slideList = slides.length ? slides.slice(0, 12) : [{ title: "Generated Artifact", bullets: [] }];

  const contentTypes = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>',
    ...slideList.map(
      (_slide, index) =>
        `<Override PartName="/ppt/slides/slide${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`,
    ),
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>',
    '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>',
    "</Types>",
  ].join("");

  const rootRels = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>',
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>',
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>',
    "</Relationships>",
  ].join("");

  const presentationRels = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    ...slideList.map(
      (_slide, index) =>
        `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${index + 1}.xml"/>`,
    ),
    "</Relationships>",
  ].join("");

  const presentationXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">',
    "<p:sldIdLst>",
    ...slideList.map((_slide, index) => `<p:sldId id="${256 + index}" r:id="rId${index + 1}"/>`),
    "</p:sldIdLst>",
    '<p:sldSz cx="9144000" cy="6858000" type="screen4x3"/>',
    '<p:notesSz cx="6858000" cy="9144000"/>',
    "</p:presentation>",
  ].join("");

  const now = new Date().toISOString();
  const coreXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
    "<dc:title>Generated Artifact</dc:title>",
    "<dc:creator>My AI Skill Tutor</dc:creator>",
    `<dcterms:created xsi:type="dcterms:W3CDTF">${escapeXml(now)}</dcterms:created>`,
    `<dcterms:modified xsi:type="dcterms:W3CDTF">${escapeXml(now)}</dcterms:modified>`,
    "</cp:coreProperties>",
  ].join("");

  const appXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">',
    "<Application>My AI Skill Tutor</Application>",
    `<Slides>${slideList.length}</Slides>`,
    "<Notes>0</Notes>",
    "<HiddenSlides>0</HiddenSlides>",
    "<MMClips>0</MMClips>",
    "<ScaleCrop>false</ScaleCrop>",
    "</Properties>",
  ].join("");

  return buildZip([
    { name: "[Content_Types].xml", data: Buffer.from(contentTypes, "utf8") },
    { name: "_rels/.rels", data: Buffer.from(rootRels, "utf8") },
    { name: "ppt/presentation.xml", data: Buffer.from(presentationXml, "utf8") },
    { name: "ppt/_rels/presentation.xml.rels", data: Buffer.from(presentationRels, "utf8") },
    ...slideList.map((slide, index) => ({
      name: `ppt/slides/slide${index + 1}.xml`,
      data: Buffer.from(buildSlideXml(slide), "utf8"),
    })),
    { name: "docProps/core.xml", data: Buffer.from(coreXml, "utf8") },
    { name: "docProps/app.xml", data: Buffer.from(appXml, "utf8") },
  ]);
}

function buildHtmlArtifact(descriptor: ArtifactDescriptor) {
  const title = escapeHtml(descriptor.title);
  const description = escapeHtml(descriptor.description);
  const kind = escapeHtml(descriptor.kindLabel);
  const projectSlug = escapeHtml(descriptor.projectSlug);
  const generatedAt = escapeHtml(descriptor.generatedAtIso);

  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${title} | Artifact</title>`,
    "<style>body{font-family:Inter,Arial,sans-serif;background:#0f172a;color:#e2e8f0;margin:0;padding:32px}main{max-width:820px;margin:0 auto;background:#111827;border:1px solid #1f2937;border-radius:16px;padding:24px}h1{margin:0 0 8px;font-size:28px}p{line-height:1.6}dt{color:#94a3b8;font-size:12px;text-transform:uppercase;letter-spacing:.08em}dd{margin:4px 0 14px}</style>",
    "</head>",
    "<body>",
    "<main>",
    `<h1>${title}</h1>`,
    `<p>${description}</p>`,
    "<dl>",
    "<dt>Project</dt>",
    `<dd>${projectSlug}</dd>`,
    "<dt>Artifact Type</dt>",
    `<dd>${kind}</dd>`,
    "<dt>Generated</dt>",
    `<dd>${generatedAt}</dd>`,
    "</dl>",
    "</main>",
    "</body>",
    "</html>",
  ].join("");
}

function mimeByExtension(ext: string) {
  switch (ext) {
    case "html":
      return "text/html; charset=utf-8";
    case "pdf":
      return "application/pdf";
    case "docx":
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    case "pptx":
      return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    case "txt":
      return "text/plain; charset=utf-8";
    default:
      return "application/octet-stream";
  }
}

function safeFilename(name: string, ext: string) {
  const base = name
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "artifact";
  return `${base}.${ext}`;
}

// --- real content renderers (Phase 2.1) --------------------------------------
// These feed the writers above with the persisted structured content instead
// of the legacy title+timestamp placeholder.

function websiteContentToHtml(content: WebsiteContent, descriptor: ArtifactDescriptor) {
  const sections = content.sections
    .map((section, index) => {
      const bullets = section.bullets?.length
        ? `<ul>${section.bullets.map((bullet) => `<li>${escapeHtml(bullet)}</li>`).join("")}</ul>`
        : "";
      return `<section id="section-${index + 1}"><h2>${escapeHtml(section.heading)}</h2><p>${escapeHtml(section.body)}</p>${bullets}</section>`;
    })
    .join("");

  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${escapeHtml(content.title)}</title>`,
    `<style>
      *{box-sizing:border-box}html{scroll-padding-top:24px}
      body{font:17px/1.6 system-ui,sans-serif;margin:0;color:#13172b;background:#fff;overflow-wrap:anywhere}
      main{max-width:1050px;margin:0 auto;padding:clamp(20px,6vw,76px)}
      header{padding:clamp(24px,6vw,76px);background:#eff3ff;border-radius:24px;position:relative;overflow:hidden}
      header:before{content:"";display:block;width:44px;height:12px;background:#2245e8;transform:skewX(-26deg);margin-bottom:30px}
      h1,h2{letter-spacing:-.045em;line-height:1.07;text-wrap:balance;margin:0 0 16px}
      h1{font-size:clamp(2.1rem,6vw,4.5rem);max-width:20ch}
      .tagline{font-size:clamp(1rem,2vw,1.3rem);max-width:48ch}
      .cta{display:inline-block;margin-top:28px;padding:12px 22px;border-radius:10px;background:#2245e8;color:white;font-weight:650;text-decoration:none}
      .cta:hover{background:#1831a7}.cta:focus-visible{outline:3px solid #13172b;outline-offset:4px}
      section{display:grid;grid-template-columns:1fr 1.65fr;gap:14px 42px;padding:42px 0;border-bottom:1px solid #dce1ef}
      h2{font-size:clamp(1.45rem,3vw,2rem);margin:0;grid-row:span 2}p,ul{color:#4a5268;margin:0}ul{padding-left:20px}li::marker{color:#2245e8}
      footer{margin:32px auto;font-size:14px;color:#59647c}
      @media(max-width:680px){section{display:block;padding:26px 0}h2,p{margin-bottom:10px}}
      @media print{.cta{display:none}header{padding:0}section{break-inside:avoid}}
    </style>`,
    "</head>",
    "<body>",
    "<main>",
    "<header>",
    `<h1>${escapeHtml(content.title)}</h1>`,
    `<p class="tagline">${escapeHtml(content.tagline)}</p>`,
    content.heroCta && sections ? `<a class="cta" href="#section-1">${escapeHtml(content.heroCta)}</a>` : "",
    "</header>",
    sections,
    `<footer>${escapeHtml(content.footerNote)} &middot; ${escapeHtml(descriptor.projectSlug)}</footer>`,
    "</main>",
    "</body>",
    "</html>",
  ].join("");
}

function deckContentToSlides(content: DeckContent): PptxSlide[] {
  return [
    { title: content.title, bullets: [content.subtitle] },
    ...content.slides.map((slide) => ({
      title: slide.title,
      bullets: slide.bullets,
      notes: slide.speakerNotes,
    })),
  ];
}

async function renderStoredContent(record: ArtifactContentRecord, descriptor: ArtifactDescriptor, ext: string): Promise<Buffer | null> {
  switch (record.contentKind) {
    case "website": {
      const content = record.content as WebsiteContent;
      if (ext === "html") return Buffer.from(websiteContentToHtml(content, descriptor), "utf8");
      return null;
    }
    case "resume": {
      const doc = resumeDocument(record.content as ResumeContent);
      if (ext === "docx") return buildDocxBuffer(doc);
      if (ext === "pdf") return buildPdfBuffer(doc);
      if (ext === "txt") return Buffer.from(documentToText(doc), "utf8");
      return null;
    }
    case "deck": {
      const content = record.content as DeckContent;
      if (ext === "pptx") return buildPptxBuffer(deckContentToSlides(content));
      const doc = deckDocument(content);
      if (ext === "pdf") return buildPdfBuffer(doc);
      if (ext === "txt") return Buffer.from(documentToText(doc), "utf8");
      return null;
    }
    case "brief": {
      const doc = briefDocument(record.content as BriefContent);
      if (ext === "pdf") return buildPdfBuffer(doc);
      if (ext === "docx") return buildDocxBuffer(doc);
      if (ext === "txt") return Buffer.from(documentToText(doc), "utf8");
      return null;
    }
    default:
      return null;
  }
}

function artifactResponse(payload: Buffer, fileName: string, ext: string, renderer: string) {
  const filename = safeFilename(fileName, ext);
  const disposition = ext === "html" ? "inline" : "attachment";
  return new Response(new Uint8Array(payload), {
    status: 200,
    headers: {
      "content-type": mimeByExtension(ext),
      "content-length": String(payload.length),
      "content-disposition": `${disposition}; filename="${filename}"`,
      "cache-control": "public, max-age=60, s-maxage=60",
      "x-artifact-renderer": renderer,
    },
  });
}

export async function GET(_req: Request, context: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await context.params;
  const parts = slug.map((part) => sanitizePart(part)).filter((part): part is string => Boolean(part));
  if (!parts.length) {
    return new Response("Artifact not found", { status: 404 });
  }

  const fileName = parts[parts.length - 1];
  const ext = extFromName(fileName);
  if (!ext || !["html", "pdf", "docx", "pptx", "txt"].includes(ext)) {
    return new Response("Unsupported artifact type", { status: 404 });
  }

  const descriptor = await resolveDescriptor(parts, fileName);
  if (!descriptor) {
    return new Response("Artifact not found", { status: 404 });
  }

  // Phase 2.1: artifacts render from persisted, LLM-generated content.
  const artifactUrl = `/generated/${parts.join("/")}`;
  const stored = await getArtifactContentByUrl(artifactUrl).catch(() => null);
  if (stored) {
    const payload = await renderStoredContent(stored, descriptor, ext);
    if (payload) {
      return artifactResponse(payload, fileName, ext, "generated-route-v2");
    }
  }

  // The fictional example profile's outputs render their labelled example content.
  if (descriptor.projectSlug === "demo") {
    const example = exampleArtifactRecord(artifactUrl);
    const payload = example ? await renderStoredContent(example, descriptor, ext) : null;
    if (payload) {
      return artifactResponse(payload, fileName, ext, "example-artifact");
    }
  }

  // No persisted content: only the demo slug may render the descriptor shell.
  // Real artifact URLs without content 404 — placeholders are never emitted.
  if (descriptor.projectSlug !== "demo") {
    return new Response("Artifact content not found", { status: 404 });
  }

  const lines = descriptorLines(descriptor);
  const payload = ext === "html"
    ? Buffer.from(buildHtmlArtifact(descriptor), "utf8")
    : ext === "pdf"
      ? await buildPdfBuffer(descriptorDocument(descriptor))
      : ext === "pptx"
        ? buildPptxBuffer([{ title: lines[0] ?? "Example artifact", bullets: lines.slice(1, 8) }])
      : ext === "docx"
        ? buildDocxBuffer(descriptorDocument(descriptor))
        : Buffer.from(lines.join("\n"), "utf8");

  return artifactResponse(payload, fileName, ext, "generated-route-v1");
}
