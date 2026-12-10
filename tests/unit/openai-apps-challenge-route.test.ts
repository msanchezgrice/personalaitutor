import { afterEach, describe, expect, test, vi } from "vitest";
import { GET } from "../../apps/web/app/.well-known/openai-apps-challenge/route";

/** The ChatGPT directory's domain check: the configured token as plain text, else a 404. */
describe("GET /.well-known/openai-apps-challenge", () => {
  afterEach(() => vi.unstubAllEnvs());

  test("is a 404 until a token is configured", async () => {
    vi.stubEnv("OPENAI_APPS_CHALLENGE", "");
    const response = GET();
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("Not found");
  });

  test("serves the token as plain text, trimmed, and never cached", async () => {
    vi.stubEnv("OPENAI_APPS_CHALLENGE", "  openai-domain-verification=abc123DEF_456  \n");
    const response = GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe("openai-domain-verification=abc123DEF_456");
  });

  test("a value that is not token-shaped is never echoed", async () => {
    vi.stubEnv("OPENAI_APPS_CHALLENGE", "<script>alert(1)</script>");
    expect(GET().status).toBe(404);
  });
});
