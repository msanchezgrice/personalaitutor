import vm from "node:vm";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { isDashboardCopyNoise, sanitizeDashboardCopy } from "../../apps/web/lib/dashboard-copy";

/**
 * Live E2E fix (2026-07-07 night, finding #3): the Home hero leaked raw
 * event-log text — "start here: AI Tutor reply generated for: hey". Chat and
 * event-log bookkeeping messages must never surface as dashboard copy; when
 * every candidate is noise, the default line renders instead.
 */

const pagePath = path.resolve(process.cwd(), "apps/web/app/dashboard/page.tsx");
const runtimePath = path.resolve(process.cwd(), "apps/web/public/gemini-runtime.js");

describe("sanitizeDashboardCopy", () => {
  test("blocks chat/event-log bookkeeping patterns", () => {
    expect(sanitizeDashboardCopy("AI Tutor reply generated for: hey")).toBe("");
    expect(sanitizeDashboardCopy("Reply generated for: what should I do next")).toBe("");
    expect(sanitizeDashboardCopy("ai tutor REPLY GENERATED for: hey")).toBe("");
    expect(sanitizeDashboardCopy("Queued memory.refresh job")).toBe("");
    // Live QA 2026-12-08: the hero read "pdf generation completed" and
    // "start here: Artifact generated: pdf".
    expect(sanitizeDashboardCopy("pdf generation completed")).toBe("");
    expect(sanitizeDashboardCopy("Artifact generated: pdf")).toBe("");
    expect(sanitizeDashboardCopy("My AI Skill Tutor reply generated for: hi")).toBe("");
  });

  test("passes real copy through unchanged", () => {
    expect(sanitizeDashboardCopy("You shipped the ICP interview guide — next up: synthesize findings.")).toBe(
      "You shipped the ICP interview guide — next up: synthesize findings.",
    );
  });

  test("empty and nullish input stays empty", () => {
    expect(sanitizeDashboardCopy("")).toBe("");
    expect(sanitizeDashboardCopy(null)).toBe("");
    expect(sanitizeDashboardCopy(undefined)).toBe("");
    expect(sanitizeDashboardCopy("   ")).toBe("");
  });

  test("isDashboardCopyNoise matches the patterns case-insensitively", () => {
    expect(isDashboardCopyNoise("AI Tutor reply generated for: hey")).toBe(true);
    expect(isDashboardCopyNoise("reply generated for: x")).toBe(true);
    expect(isDashboardCopyNoise("memory.refresh")).toBe(true);
    expect(isDashboardCopyNoise("Ship one concrete task today.")).toBe(false);
  });
});

describe("dashboard home hero uses the shared sanitizer", () => {
  test("the server page imports the shared sanitizer instead of a local copy", () => {
    const source = readFileSync(pagePath, "utf8");
    expect(source).toContain('from "@/lib/dashboard-copy"');
    expect(source).not.toContain("function sanitizeDashboardCopy");
  });

  test("the hero no longer reads event-log or build-log lines", () => {
    // Live QA 2026-12-08: "project.chat completed" and "User message: ..."
    // reached the hero. It now uses the daily summary or product copy only.
    const source = readFileSync(pagePath, "utf8");
    const hero = source.slice(source.indexOf("const todayUpdateText"), source.indexOf("const skills"));
    expect(hero).not.toContain("latestEvents");
    expect(hero).not.toContain("buildLog");
    expect(hero).toContain("sanitizeDashboardCopy(summary?.dailyUpdate?.summary)");
  });

  test("gemini-runtime hero copy uses the daily summary and product copy only", () => {
    const source = readFileSync(runtimePath, "utf8");
    expect(source).toContain('"ai tutor reply generated"');
    expect(source).toContain('"generation completed"');
    expect(source).not.toContain("function latestEventMessage");
    expect(source).not.toContain("function latestBuildLogMessage");
    expect(source).not.toContain("function latestChatCacheMessage");
    const hero = source.slice(source.indexOf("var todayUpdateText"), source.indexOf("var homeRenderState"));
    expect(hero).toContain("isDashboardCopyNoise(summary.dailyUpdate.summary)");
    expect(hero).not.toContain("latestEvents");
  });
});

describe("dashboard work prompt", () => {
  test("the current step is preferred over generic encouragement and completed steps never appear", async () => {
    const { nextProjectStep } = await import("../../apps/web/lib/dashboard-copy");
    expect(nextProjectStep([
      { title: "Define the goal", status: "completed" },
      { title: "Write a brief", status: "in_progress" },
      { title: "Make the slide", status: "not_started" },
    ])).toBe("Write a brief");
    expect(nextProjectStep([{ title: "Done", status: "completed" }])).toBe("");
    expect(nextProjectStep([{ title: "AI tutor reply generated for: test", status: "not_started" }])).toBe("");
  });

  test("the server and hydrated banner keep a single specific title and action", () => {
    const server = readFileSync(pagePath, "utf8");
    const client = readFileSync(runtimePath, "utf8");
    for (const source of [server, client]) {
      expect(source).toContain("Continue project");
      expect(source).toContain("Start a project");
      expect(source).not.toContain("Welcome to your dashboard:");
      expect(source).not.toContain("Start Recommended Work");
      expect(source).not.toContain("You are set up for focused progress today");
    }
    const shell = readFileSync(path.resolve(process.cwd(), "apps/web/components/dashboard-runtime-shell.tsx"), "utf8");
    expect(shell).toContain('aria-current={active ? "page" : undefined}');
    expect(shell).not.toContain("/assets/avatar.png");
    expect(shell).not.toContain("/assets/badge.png");
  });
});

test("the server and hydrated dashboard keep the full exercise inside the workbench", async () => {
  const { nextProjectStep } = await import("../../apps/web/lib/dashboard-copy");
  const source = readFileSync(path.resolve(process.cwd(), "apps/web/public/gemini-runtime.js"), "utf8");
  const fn = source.slice(source.indexOf("function briefStep("), source.indexOf("function isDashboardCopyNoise"));
  const longTitle = "Compare and check ".repeat(12).trim();
  for (const [title, expected] of [
    ["List your real tasks (7 min). Write down 10 tasks you did. Paste this prompt: ...", "List your real tasks (7 min)"],
    ["Ask a colleague for feedback\nUse this prompt: ...", "Ask a colleague for feedback"],
    ["Set a $49.99 price, then compare it with the U.S. average", "Set a $49.99 price, then compare it with the U.S. average"],
    ["Write an action plan", "Write an action plan"],
    [longTitle, "Compare and check ".repeat(5).trim() + "…"],
  ]) {
    expect(nextProjectStep([{title, status:"in_progress"}])).toBe(expected);
    expect(vm.runInNewContext(fn + "\nbriefStep(title)", {title})).toBe(expected);
  }
});
