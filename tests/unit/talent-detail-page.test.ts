import { beforeEach, describe, expect, test } from "vitest";
// eslint-disable-next-line import/no-relative-packages -- matches existing test convention
import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { resetStateForTests, upsertUserProfile } from "@aitutor/shared";
import TalentDetailPage, { generateMetadata } from "@/app/employers/talent/[handle]/page";

/**
 * QA 2026-12-09 #9: the talent detail page was a dead end with the wrong
 * <title>. It now links to the candidate's public proof page when they have
 * a published one, and has its own title.
 */
describe("employer talent detail page (memory mode)", () => {
  beforeEach(() => {
    resetStateForTests();
  });

  test("links to the candidate's public proof page when it is published", async () => {
    upsertUserProfile({
      id: "user-talent-1",
      handle: "candidate-001",
      name: "Candidate 001",
      headline: "Product Manager",
      bio: "Proof in public.",
      careerPathId: "product-management",
      published: true,
      skills: [],
      tools: [],
      socialLinks: {},
    });
    const html = renderToStaticMarkup(await TalentDetailPage({ params: Promise.resolve({ handle: "candidate-001" }) }));
    expect(html).toContain('data-testid="talent-public-profile-link"');
    expect(html).toContain('href="/u/candidate-001"');
  });

  test("shows no profile link when there is no published profile", async () => {
    const html = renderToStaticMarkup(await TalentDetailPage({ params: Promise.resolve({ handle: "candidate-002" }) }));
    expect(html).toContain("Back to the talent pool");
    expect(html).not.toContain('data-testid="talent-public-profile-link"');
  });

  test("has its own page title", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ handle: "candidate-002" }) });
    expect(metadata.title).toBe("Candidate 002, Marketing Lead | Talent | My AI Skill Tutor");
    expect(metadata.title).not.toContain("Map Your Experience");
  });
});
