import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const read = (file: string) => readFileSync(path.resolve(process.cwd(), file), "utf8");

/**
 * QA 2026-12-09: the dashboard sidebar "Public Profile" link was href="#"
 * for learners without a published profile. It now points at /u/{handle}
 * or is hidden.
 */
describe("dashboard sidebar public profile link", () => {
  test("the shell never renders a dead # link", () => {
    const shell = read("apps/web/components/dashboard-runtime-shell.tsx");
    expect(shell).not.toContain('publicProfileUrl?.trim() || "#"');
    expect(shell).not.toContain('publicProfileUrl === "#"');
    expect(shell).toContain('style={publicProfileUrl ? undefined : { display: "none" }}');
  });

  test("the runtime hides the link instead of pointing it at #", () => {
    const runtime = read("apps/web/public/gemini-runtime.js");
    const start = runtime.indexOf("function setPublicProfileLinkState");
    const body = runtime.slice(start, runtime.indexOf("function renameSocialNavLabels"));
    expect(body).not.toContain('"href", "#"');
    expect(body).toContain('node.style.display = "none"');
    expect(runtime).toContain('setPublicProfileLinkState(node, "/u/" + ctx.handle, true)');
  });
});
