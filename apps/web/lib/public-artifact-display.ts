import type { ProjectArtifact } from "@aitutor/shared";

/**
 * How one attached output reads on a public project page: a human name, the
 * link that opens it, and whether it is an uploaded image to show inline.
 * The raw URL is never meant to be printed.
 */
export type PublicArtifactDisplay = {
  name: string;
  /** Safe link to the file (http(s), a site-relative path, or an inline image), or null. */
  href: string | null;
  /** True for uploaded PNG/JPEG/WEBP files. */
  image: boolean;
  /** A link a browser will open in a new tab, or null (browsers refuse to open inline "data:" files). */
  openHref: string | null;
};

const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp"]);
const DATA_IMAGE = /^data:image\/(png|jpe?g|webp);/i;

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function lastPathSegment(url: string) {
  if (url.startsWith("data:")) return "";
  try {
    const path = new URL(url, "https://example.invalid").pathname;
    return decodeURIComponent(path.split("/").pop() ?? "");
  } catch {
    return "";
  }
}

function extension(name: string) {
  const match = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  return match ? match[1] : "";
}

/** The upload's file name: the original one, else the stored name without its "{timestamp}-" prefix. */
function uploadFileName(artifact: ProjectArtifact) {
  const metadata = artifact.metadata ?? {};
  const original = text(metadata.originalFileName);
  if (original) return original;
  const stored = lastPathSegment(text(metadata.objectPath) || artifact.url);
  return stored.replace(/^\d{10,}-/, "");
}

function safeHref(url: string, options: { allowInlineImage?: boolean } = {}): string | null {
  const value = url.trim();
  if (!value) return null;
  if (DATA_IMAGE.test(value)) return options.allowInlineImage ? value : null;
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function describePublicArtifact(artifact: ProjectArtifact): PublicArtifactDisplay {
  const kind = String(artifact.kind);
  // Only an upload may be an inline image; any other kind must be a real address.
  const href = safeHref(artifact.url, { allowInlineImage: kind === "proof_upload" });
  const openHref = href && !href.startsWith("data:") ? href : null;
  const metadata = artifact.metadata ?? {};

  if (kind === "proof_upload") {
    const fileName = uploadFileName(artifact);
    const isImage =
      Boolean(href) &&
      (DATA_IMAGE.test(artifact.url) ||
        IMAGE_EXTENSIONS.has(extension(fileName)) ||
        IMAGE_EXTENSIONS.has(extension(lastPathSegment(artifact.url))));
    return { name: fileName || "Uploaded file", href, image: isImage, openHref };
  }

  switch (kind) {
    case "resume_pdf":
      return { name: "Résumé (PDF)", href, image: false, openHref };
    case "resume_docx":
      return { name: "Résumé (Word)", href, image: false, openHref };
    case "pdf":
      return { name: "Project brief (PDF)", href, image: false, openHref };
    case "pptx":
      return { name: "Slides", href, image: false, openHref };
    case "website":
      return { name: "Website", href, image: false, openHref };
    case "proof_link":
      return { name: text(metadata.label) || "Link", href, image: false, openHref };
    default:
      return { name: text(metadata.label) || "Attached file", href, image: false, openHref };
  }
}
