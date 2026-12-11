import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { getOrCreateUnsubscribeToken } from "@aitutor/shared";
import { resetMemoryUnsubscribeStore } from "../../apps/web/lib/email-unsubscribe";
import { GET, POST } from "../../apps/web/app/unsubscribe/route";

const ORIGIN = "https://www.myaiskilltutor.com";

let store: ReturnType<typeof resetMemoryUnsubscribeStore>;
let token: string;

beforeEach(async () => {
  store = resetMemoryUnsubscribeStore();
  const created = await getOrCreateUnsubscribeToken(store, "person@mail.com");
  if (!created.ok) throw new Error("token");
  token = created.token;
});

function req(method: string, query: string, init: { body?: string; contentType?: string } = {}) {
  return new Request(`${ORIGIN}/unsubscribe${query}`, {
    method,
    headers: init.contentType ? { "content-type": init.contentType } : undefined,
    body: init.body,
  });
}

describe("/unsubscribe", () => {
  test("GET shows one confirmation button and does NOT unsubscribe (link scanners)", async () => {
    const res = await GET(req("GET", `?t=${token}`));
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("<form");
    expect(html).toContain('method="post"');
    expect(html).toContain(`value="${token}"`);
    expect(html).not.toContain("person@mail.com");
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
    expect(store.rows.get("person@mail.com")?.unsubscribedAt).toBeNull();
  });

  test("POST from the form unsubscribes and confirms", async () => {
    const res = await POST(req("POST", "", { body: `t=${token}`, contentType: "application/x-www-form-urlencoded" }));
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("unsubscribed");
    expect(store.rows.get("person@mail.com")?.unsubscribedAt).toBeTruthy();
    expect(store.rows.get("person@mail.com")?.source).toBe("link");
  });

  test("RFC 8058 one-click POST (token in the URL) unsubscribes", async () => {
    const res = await POST(
      req("POST", `?t=${token}`, { body: "List-Unsubscribe=One-Click", contentType: "application/x-www-form-urlencoded" }),
    );
    expect(res.status).toBe(200);
    expect(store.rows.get("person@mail.com")?.source).toBe("one_click");
  });

  test("an unknown token gets a neutral message and changes nothing", async () => {
    for (const res of [await GET(req("GET", "?t=unknown")), await POST(req("POST", "?t=" + "x".repeat(43)))]) {
      expect(res.status).toBe(200);
      const html = await res.text();
      expect(html).toContain("This link is not active");
      expect(html).not.toContain("<form");
    }
    expect(store.rows.get("person@mail.com")?.unsubscribedAt).toBeNull();
  });

  test("never logs or echoes an address", () => {
    const src = readFileSync(path.resolve(process.cwd(), "apps/web/app/unsubscribe/route.ts"), "utf8");
    expect(src).not.toMatch(/console\.[a-z]+\([^)]*email/i);
  });

  test("the store failing is a 503, not a fake success", async () => {
    vi.stubEnv("PERSISTENCE_MODE", "supabase");
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    try {
      const res = await POST(req("POST", `?t=${token}`, { body: "List-Unsubscribe=One-Click", contentType: "application/x-www-form-urlencoded" }));
      expect(res.status).toBe(503);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
