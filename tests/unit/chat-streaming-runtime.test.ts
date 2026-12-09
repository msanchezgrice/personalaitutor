import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

/**
 * Chat Tutor tab, 2026-12-09 (QA promise-vs-product row 24): the tab is
 * hydrated by the static Gemini runtime, so like chat-tutor-session.test.ts
 * these assert on source. Replies stream from /api/tutor/chat with a typing
 * state, carry recent turns and the lesson id, fail with a retry instead of a
 * dead end, and the "Try asking" chips are real buttons that send.
 */

const runtime = readFileSync(path.resolve(process.cwd(), "apps/web/public/gemini-runtime.js"), "utf8");
const chat = runtime.slice(runtime.indexOf("async function hydrateChatPage"), runtime.indexOf("async function hydrateSocialPage"));
const streamClient = runtime.slice(runtime.indexOf("async function streamTutorChat"), runtime.indexOf("async function hydrateChatPage"));
const page = readFileSync(path.resolve(process.cwd(), "apps/web/app/dashboard/chat/page.tsx"), "utf8");
const lesson = readFileSync(path.resolve(process.cwd(), "apps/web/components/dashboard/route-course.tsx"), "utf8");

describe("streaming chat in the runtime", () => {
  test("messages go to the streaming endpoint and are read as NDJSON", () => {
    expect(runtime).toContain('var TUTOR_CHAT_STREAM_URL = "/api/tutor/chat"');
    expect(streamClient).toContain("getReader()");
    expect(streamClient).toContain("ndjson");
    expect(streamClient).toMatch(/event\.type === "error"/);
    expect(streamClient).toContain("STREAM_INCOMPLETE");
  });

  test("the payload carries the project, the lesson id and recent turns", () => {
    // The lesson id is only sent when the chat was opened from a lesson (a null
    // moduleId used to fail outside a lesson, #33), so the payload has two shapes.
    expect(chat).toMatch(
      /streamTutorChat\(\s*chatModuleId\s*\?\s*\{ projectId: project\.id, message: text, moduleId: chatModuleId, history: turns \}\s*:\s*\{ projectId: project\.id, message: text, history: turns \}/,
    );
    expect(chat).toContain("function recentTurnsForServer(");
  });

  test("a typing state shows until the first words arrive", () => {
    expect(chat).toContain("data-chat-typing");
    expect(chat).toContain("Your tutor is typing");
    expect(chat).toMatch(/clearTyping\(pending\);[\s\S]*?replyText \+= event\.text/);
  });

  test("failures offer a retry instead of a dead end", () => {
    expect(chat).toContain("data-chat-retry");
    expect(chat).toContain("Try again");
    expect(chat).toMatch(/sendMessage\(retryText, \{ retry: true \}\)/);
  });

  test("only a missing route falls back to the one-shot endpoints", () => {
    expect(chat).toMatch(/streamErr\.status === 404 && streamErr\.code === "REQUEST_FAILED"/);
    expect(chat).toContain("legacyChatReply(project, text)");
  });

  test("starter chips send their prompt through a single delegated listener", () => {
    expect(runtime).toContain('closest("[data-chat-starter-prompt]")');
    expect(chat).toContain("activeChatStarterHandler = function (target)");
    expect(chat).toContain("bindChatStarterListener();");
  });

  test("a lesson link prefers that lesson's course project", () => {
    expect(chat).toContain("findChatModuleProject(summary, chatModuleId)");
    expect(chat).toContain('"^course-" + moduleId');
  });
});

describe("chat page", () => {
  test("starter prompts are buttons outside the transcript the runtime rewrites", () => {
    expect(page).toContain("data-chat-starter-prompt={starter.prompt}");
    expect(page).toContain('type="button"');
    expect(page).not.toMatch(/<span[^>]*>\s*Help me choose my first step/);
    const transcriptEnd = page.indexOf("</div>\n\n      {/*");
    expect(transcriptEnd).toBeGreaterThan(-1);
    expect(page.indexOf('data-chat-starters="1"')).toBeGreaterThan(transcriptEnd);
  });

  test("the dead attachment button is gone", () => {
    expect(page).not.toContain("fa-paperclip");
  });

  test("the page reads ?module= and builds module-aware starters", () => {
    expect(page).toContain("moduleIdFromSearch(");
    expect(page).toContain("buildTutorStarterPrompts({");
    expect(page).toContain("Back to the lesson");
  });

  test("a lesson page links to the chat with its module id", () => {
    expect(lesson).toContain("/dashboard/chat?module=${encodeURIComponent(module.id)}");
    expect(lesson).toContain("Ask your tutor about this lesson");
  });
});
