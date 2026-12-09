import { beforeEach, describe, expect, it } from "vitest";
import {
  TUTOR_CHAT_LIMIT,
  TUTOR_CHAT_WINDOW_MS,
  checkTutorChatRateLimit,
  resetTutorChatRateLimitForTests,
} from "@/lib/tutor-chat/rate-limit";

describe("tutor chat rate limit", () => {
  beforeEach(() => resetTutorChatRateLimitForTests());

  it("allows up to the limit, then asks the learner to wait", () => {
    const now = 1_000_000;
    for (let i = 0; i < TUTOR_CHAT_LIMIT; i += 1) {
      expect(checkTutorChatRateLimit("user-a", now + i).ok).toBe(true);
    }
    const blocked = checkTutorChatRateLimit("user-a", now + TUTOR_CHAT_LIMIT);
    expect(blocked.ok).toBe(false);
    expect(checkTutorChatRateLimit("user-b", now).ok).toBe(true);
    expect(checkTutorChatRateLimit("user-a", now + TUTOR_CHAT_WINDOW_MS + 1).ok).toBe(true);
  });
});
