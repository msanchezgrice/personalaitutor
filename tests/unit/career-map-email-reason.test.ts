import { afterEach, describe, expect, it, vi } from "vitest";
import { EXAMPLE_CAREER_MAP } from "@aitutor/shared";
import { sendCareerMapEmailWithReason } from "../../apps/web/lib/career-map/email";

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
