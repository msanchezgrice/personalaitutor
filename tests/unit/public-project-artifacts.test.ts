import { beforeEach, describe, expect, test, vi } from "vitest";
import React from "react";
// eslint-disable-next-line import/no-relative-packages -- matches existing test convention
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { createProject, recordProjectArtifact, resetStateForTests, upsertUserProfile } from "@aitutor/shared";

/**
 * Attached outputs on the public project page: uploaded images show as an
 * image with a caption and a link to the full file; everything else is a
 * named link. The raw URL is never printed as text.
 */

const authSeedMock = vi.hoisted(() => vi.fn(async () => null as { userId: string } | null));
vi.mock("@/lib/auth", () => ({ getAuthSeed: authSeedMock }));
vi.stubGlobal("React", React);

import PublicProjectPage from "@/app/u/[handle]/projects/[projectSlug]/page";
import { describePublicArtifact } from "@/lib/public-artifact-display";

const IMAGE_URL =
  "https://abc.supabase.co/storage/v1/object/public/project-proof-artifacts/projects/prj_1/1733840000000-refund_queue_after.png";
const PDF_UPLOAD_URL =
  "https://abc.supabase.co/storage/v1/object/public/project-proof-artifacts/projects/prj_1/1733840000001-policy_notes.pdf";

function seed() {
  const profile = upsertUserProfile({
    id: "user-artifacts-1",
    handle: "artifact-builder",
    name: "Artifact Builder",
    headline: "Support Operations Specialist",
    published: true,
    skills: [],
  });
  const project = createProject({ userId: profile.id, title: "Refund Triage Copilot", description: "Sorts refund tickets." });
  if (!project) throw new Error("TEST_PROJECT_CREATE_FAILED");
  const add = (kind: string, url: string, metadata: Record<string, unknown>) =>
    recordProjectArtifact({ projectId: project.id, userId: profile.id, kind, url, logMessage: "added", metadata });
  add("proof_upload", IMAGE_URL, {
    source: "proof_upload",
    originalFileName: "refund queue after.png",
    objectPath: "projects/prj_1/1733840000000-refund_queue_after.png",
    note: "private note that is not a caption",
  });
  add("proof_upload", PDF_UPLOAD_URL, { source: "proof_upload", originalFileName: "policy notes.pdf" });
  add("resume_pdf", `/generated/${project.slug}/resume_pdf-1.pdf`, { source: "generated_artifact", contentId: "c1" });
  add("pdf", `/generated/${project.slug}/pdf-1.pdf`, { source: "generated_artifact", contentId: "c2" });
  add("pptx", `/generated/${project.slug}/pptx-1.pptx`, { source: "generated_artifact", contentId: "c3" });
  add("website", `/generated/${project.slug}/website-1.html`, { source: "generated_artifact", contentId: "c4" });
  add("proof_link", "https://github.com/artifact-builder/refund-triage", { source: "proof_link", label: "Source code on GitHub" });
  return { profile, project };
}

async function render(handle: string, projectSlug: string) {
  const element = await PublicProjectPage({ params: Promise.resolve({ handle, projectSlug }) });
  return renderToStaticMarkup(element);
}

/** Visible text only: tags (and their attributes) removed. */
function visibleText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&");
}

beforeEach(() => {
  resetStateForTests();
  authSeedMock.mockResolvedValue(null);
});

describe("public project page attached outputs", () => {
  test("portfolio puts the work before the timeline and labels the artifact section for assistive tech", async () => {
    const { profile, project } = seed();
    const html = await render(profile.handle, project.slug);
    expect(html).toContain('aria-labelledby="work-heading"');
    expect(html).toContain('id="work-heading"');
    expect(html.indexOf('id="work-heading"')).toBeLessThan(html.indexOf('id="history-heading"'));
    expect(html).toContain('href="#work"');
    expect(html).not.toContain("/assets/avatar.png");
  });

  test("an uploaded image renders as a lazy <img> with alt, size, caption and a link to the full file", async () => {
    const { profile, project } = seed();
    const html = await render(profile.handle, project.slug);
    const img = html.match(/<img[^>]*src="https:\/\/abc\.supabase\.co[^"]*"[^>]*>/)?.[0] ?? "";
    expect(img).not.toBe("");
    expect(img).toContain('loading="lazy"');
    expect(img).toMatch(/width="\d+"/);
    expect(img).toMatch(/height="\d+"/);
    expect(img).toMatch(/alt="[^"]*refund queue after\.png[^"]*"/);
    expect(html).toContain("<figcaption");
    expect(html).toMatch(new RegExp(`<a[^>]*href="${IMAGE_URL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>[^<]*Open full image`));
    // The upload note is the learner's own text, not a public caption.
    expect(html).not.toContain("private note that is not a caption");
  });

  test("every other artifact is a named link, and no raw URL appears as text", async () => {
    const { profile, project } = seed();
    const html = await render(profile.handle, project.slug);
    const text = visibleText(html);
    for (const name of ["Résumé (PDF)", "Project brief (PDF)", "Slides", "Website", "policy notes.pdf", "Source code on GitHub"]) {
      expect(text).toContain(name);
    }
    expect(text).not.toContain("supabase.co");
    expect(text).not.toContain("/generated/");
    expect(text).not.toContain("github.com/artifact-builder");
    expect(html).toContain(`href="/generated/${project.slug}/resume_pdf-1.pdf"`);
    expect(html).toContain(`href="${PDF_UPLOAD_URL}"`);
    // Only the uploaded image is an image; the PDF upload is not.
    expect(html.match(/<img[^>]*supabase/g)?.length).toBe(1);
  });
});

describe("describePublicArtifact", () => {
  test("names and image detection", () => {
    expect(describePublicArtifact({ kind: "resume_pdf", url: "/generated/x/resume_pdf-1.pdf", createdAt: "" })).toMatchObject({
      name: "Résumé (PDF)",
      image: false,
    });
    expect(describePublicArtifact({ kind: "resume_docx", url: "/generated/x/r.docx", createdAt: "" }).name).toBe("Résumé (Word)");
    expect(describePublicArtifact({ kind: "pdf", url: "/generated/x/pdf-1.pdf", createdAt: "" }).name).toBe("Project brief (PDF)");
    expect(describePublicArtifact({ kind: "proof_upload", url: "https://h/x/1733840000000-shot.JPG", createdAt: "" })).toMatchObject({
      name: "shot.JPG",
      image: true,
    });
    expect(describePublicArtifact({ kind: "proof_upload", url: "data:image/webp;base64,AAAA", createdAt: "", metadata: { originalFileName: "a.webp" } })).toMatchObject({
      name: "a.webp",
      image: true,
    });
    expect(describePublicArtifact({ kind: "proof_upload", url: "https://h/x/notes.txt", createdAt: "" }).image).toBe(false);
    // Only uploads are shown as images: a pasted link to an image stays a link.
    expect(describePublicArtifact({ kind: "proof_link", url: "https://h/x/pic.png", createdAt: "", metadata: { label: "Pic" } })).toMatchObject({
      name: "Pic",
      image: false,
    });
    // An inline upload shows as a picture but is never a link: browsers refuse to open "data:" files.
    const inline = describePublicArtifact({ kind: "proof_upload", url: "data:image/png;base64,AAAA", createdAt: "" });
    expect(inline.href).toBe("data:image/png;base64,AAAA");
    expect(inline.openHref).toBeNull();
    // Inline data is accepted for uploads only.
    const pastedData = describePublicArtifact({ kind: "proof_link", url: "data:image/png;base64,AAAA", createdAt: "" });
    expect(pastedData.href).toBeNull();
    expect(pastedData.openHref).toBeNull();
    expect(describePublicArtifact({ kind: "pdf", url: "/generated/x/pdf-1.pdf", createdAt: "" }).openHref).toBe("/generated/x/pdf-1.pdf");
    // Unsafe schemes never become links.
    expect(describePublicArtifact({ kind: "proof_link", url: "javascript:alert(1)", createdAt: "" }).href).toBeNull();
  });
});
