import { afterEach, describe, expect, it, vi } from "vitest";
import { EXAMPLE_CAREER_MAP } from "@aitutor/shared";
import { sendCareerMapEmailWithReason } from "../../apps/web/lib/career-map/email";
import { getUnsubscribeStore, resetMemoryUnsubscribeStore } from "../../apps/web/lib/email-unsubscribe";

const TO = "person-under-test@example.com";
const MAP_URL = "https://www.myaiskilltutor.com/map/abc";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function capturedLogs() {
  const lines: string[] = [];
  vi.spyOn(console, "warn").mockImplementation((...args) => void lines.push(args.join(" ")));
  vi.spyOn(console, "error").mockImplementation((...args) => void lines.push(args.join(" ")));
  return lines;
}

describe("Career Map email records why it was not sent", () => {
  it("names a missing sender and logs one structured line without the address", async () => {
    vi.stubEnv("RESEND_API_KEY", "fake-local-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const lines = capturedLogs();

    const result = await sendCareerMapEmailWithReason({ to: TO, map: EXAMPLE_CAREER_MAP, mapUrl: MAP_URL, mapId: "map_1" });
    expect(result).toEqual({ sent: false, reason: "RESEND_FROM_EMAIL_MISSING" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(lines.join("\n")).toContain("[career-map-email] not_sent map=map_1 reason=RESEND_FROM_EMAIL_MISSING");
    expect(lines.join("\n")).not.toContain(TO);
  });

  it("records the provider status when Resend refuses the send", async () => {
    vi.stubEnv("RESEND_API_KEY", "fake-local-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "My AI Skill Tutor <hello@brand.test>");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 422, text: async () => `bad address ${TO}` }));
    const lines = capturedLogs();

    const result = await sendCareerMapEmailWithReason({ to: TO, map: EXAMPLE_CAREER_MAP, mapUrl: MAP_URL, mapId: "map_2" });
    expect(result).toEqual({ sent: false, reason: "RESEND_RESPONSE_422" });
    expect(lines.join("\n")).toContain("reason=RESEND_RESPONSE_422");
    expect(lines.join("\n")).not.toContain(TO);
  });

  it("names a missing API key", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("RESEND_FROM_EMAIL", "My AI Skill Tutor <hello@brand.test>");
    capturedLogs();
    const result = await sendCareerMapEmailWithReason({ to: TO, map: EXAMPLE_CAREER_MAP, mapUrl: MAP_URL, mapId: "map_3" });
    expect(result).toEqual({ sent: false, reason: "RESEND_API_KEY_MISSING" });
  });

  it("reports a send", async () => {
    vi.stubEnv("RESEND_API_KEY", "fake-local-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "My AI Skill Tutor <hello@brand.test>");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, text: async () => "" });
    vi.stubGlobal("fetch", fetchMock);
    const result = await sendCareerMapEmailWithReason({ to: TO, map: EXAMPLE_CAREER_MAP, mapUrl: MAP_URL, mapId: "map_4" });
    expect(result).toEqual({ sent: true, reason: null });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).from).toBe("My AI Skill Tutor <hello@brand.test>");
  });
});

describe("Career Map email carries an unsubscribe link and is sent even to an opted-out address", () => {
  it("adds the footer link for the address (no List-Unsubscribe headers: it is the email the person just asked for)", async () => {
    resetMemoryUnsubscribeStore();
    vi.stubEnv("RESEND_API_KEY", "fake-local-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "My AI Skill Tutor <hello@brand.test>");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, text: async () => "" });
    vi.stubGlobal("fetch", fetchMock);
    const result = await sendCareerMapEmailWithReason({ to: TO, map: EXAMPLE_CAREER_MAP, mapUrl: MAP_URL, mapId: "map_5" });
    expect(result.sent).toBe(true);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.text).toMatch(/Unsubscribe: https?:\/\/[^\s]+\/unsubscribe\?t=[A-Za-z0-9_-]{32,}/);
    expect(body.html).toContain("/unsubscribe?t=");
    expect(body.headers).toBeUndefined();
  });

  it("still sends to an address that unsubscribed from marketing email", async () => {
    resetMemoryUnsubscribeStore();
    const store = getUnsubscribeStore();
    await store.markUnsubscribedByEmail({ email: TO, source: "link", reason: null, nowIso: new Date().toISOString(), token: "t".repeat(43) });
    vi.stubEnv("RESEND_API_KEY", "fake-local-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "My AI Skill Tutor <hello@brand.test>");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, text: async () => "" });
    vi.stubGlobal("fetch", fetchMock);
    const result = await sendCareerMapEmailWithReason({ to: TO, map: EXAMPLE_CAREER_MAP, mapUrl: MAP_URL, mapId: "map_6" });
    expect(result.sent).toBe(true);
  });

  it("sends without the link, and says why, when no token can be had", async () => {
    resetMemoryUnsubscribeStore({ failWith: "db down" });
    vi.stubEnv("RESEND_API_KEY", "fake-local-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "My AI Skill Tutor <hello@brand.test>");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, text: async () => "" });
    vi.stubGlobal("fetch", fetchMock);
    const lines = capturedLogs();
    const result = await sendCareerMapEmailWithReason({ to: TO, map: EXAMPLE_CAREER_MAP, mapUrl: MAP_URL, mapId: "map_7" });
    expect(result.sent).toBe(true);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).text).not.toContain("/unsubscribe");
    expect(lines.join("\n")).toContain("[career-map-email] unsubscribe_link_missing map=map_7 reason=UNSUBSCRIBE_TOKEN_UNAVAILABLE");
    expect(lines.join("\n")).not.toContain(TO);
    resetMemoryUnsubscribeStore();
  });
});
