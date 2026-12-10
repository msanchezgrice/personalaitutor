import { beforeEach, describe, expect, test, vi } from "vitest";

const { ensureLiveTitleCounts } = vi.hoisted(() => ({ ensureLiveTitleCounts: vi.fn(async () => ({ source: "snapshot" as const, applied: 0 })) }));
vi.mock("@/lib/career-catalog/live-counts", () => ({ ensureLiveTitleCounts }));

import { DELETE, GET, OPTIONS, POST } from "@/app/api/mcp/route";
import { decodeHeaderValue, handlePost, isAllowedOrigin } from "@/lib/mcp/protocol";
import { createRateLimiter } from "@/lib/mcp/rate-limit";

const URL_ = "https://www.myaiskilltutor.com/api/mcp";
const MODERN = "2026-07-28";

function post(body: unknown, headers: Record<string, string> = {}, raw?: string): Request {
  return new Request(URL_, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "x-forwarded-for": `10.0.0.${Math.floor(Math.random() * 250)}`, ...headers },
    body: raw ?? JSON.stringify(body),
  });
}

function modernRequest(method: string, params: Record<string, unknown> = {}, id: number | string = 1) {
  return { jsonrpc: "2.0", id, method, params: { ...params, _meta: { "io.modelcontextprotocol/protocolVersion": MODERN, "io.modelcontextprotocol/clientCapabilities": {} } } };
}
function modernHeaders(method: string, name?: string): Record<string, string> {
  return { "MCP-Protocol-Version": MODERN, "Mcp-Method": method, ...(name ? { "Mcp-Name": name } : {}) };
}

beforeEach(() => ensureLiveTitleCounts.mockClear());

describe("2025-11-25 (initialize era)", () => {
  test("initialize round trip echoes the version, declares tools, mints no session", async () => {
    const res = await POST(post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "t", version: "1" } } }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(res.headers.get("mcp-session-id")).toBeNull();
    const body = await res.json();
    expect(body).toMatchObject({ jsonrpc: "2.0", id: 1, result: { protocolVersion: "2025-11-25", capabilities: { tools: {} }, serverInfo: { name: "com.myaiskilltutor/job-titles", version: "1.0.0" } } });
    expect(body.result.resultType).toBeUndefined();
  });

  test("an unknown requested version is answered with 2025-11-25; 2025-06-18 is echoed", async () => {
    const a = await (await POST(post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" } }))).json();
    expect(a.result.protocolVersion).toBe("2025-11-25");
    const b = await (await POST(post({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "2025-06-18" } }))).json();
    expect(b.result.protocolVersion).toBe("2025-06-18");
  });

  test("notifications/initialized -> 202 with no body", async () => {
    const res = await POST(post({ jsonrpc: "2.0", method: "notifications/initialized" }, { "MCP-Protocol-Version": "2025-11-25" }));
    expect(res.status).toBe(202);
    expect(await res.text()).toBe("");
  });

  test("ping, tools/list without modern fields, unknown method -32601 with 200", async () => {
    const h = { "MCP-Protocol-Version": "2025-11-25" };
    expect((await (await POST(post({ jsonrpc: "2.0", id: 3, method: "ping" }, h))).json()).result).toEqual({});
    const list = await (await POST(post({ jsonrpc: "2.0", id: 4, method: "tools/list" }, h))).json();
    expect(list.result.tools).toHaveLength(5);
    expect(list.result.ttlMs).toBeUndefined();
    const res = await POST(post({ jsonrpc: "2.0", id: 5, method: "resources/list" }, h));
    expect(res.status).toBe(200);
    expect((await res.json()).error.code).toBe(-32601);
  });

  test("an unsupported MCP-Protocol-Version header -> 400", async () => {
    const res = await POST(post({ jsonrpc: "2.0", id: 6, method: "tools/list" }, { "MCP-Protocol-Version": "1999-01-01" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe(-32022);
  });

  test("tools/call awaits the live counts and returns content plus structuredContent", async () => {
    const res = await POST(post({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "get_role_family", arguments: { id: "accounts-payable-specialist" } } }, { "MCP-Protocol-Version": "2025-11-25" }));
    const body = await res.json();
    expect(ensureLiveTitleCounts).toHaveBeenCalledTimes(1);
    expect(body.result.structuredContent.id).toBe("accounts-payable-specialist");
    expect(body.result.content[0].type).toBe("text");
    expect(body.result.resultType).toBeUndefined();
  });
});

describe("2026-07-28 (stateless era)", () => {
  test("server/discover", async () => {
    const res = await POST(post(modernRequest("server/discover"), modernHeaders("server/discover")));
    expect(res.status).toBe(200);
    const { result } = await res.json();
    expect(result).toMatchObject({ resultType: "complete", capabilities: { tools: {} }, cacheScope: "public" });
    expect(result.supportedVersions).toEqual(expect.arrayContaining(["2026-07-28", "2025-11-25"]));
    expect(result.ttlMs).toBeGreaterThan(0);
    expect(result._meta["io.modelcontextprotocol/serverInfo"].name).toBe("com.myaiskilltutor/job-titles");
  });

  test("tools/list carries resultType, ttlMs and cacheScope public, and does not load counts", async () => {
    const { result } = await (await POST(post(modernRequest("tools/list"), modernHeaders("tools/list")))).json();
    expect(result.resultType).toBe("complete");
    expect(result.cacheScope).toBe("public");
    expect(result.ttlMs).toBeGreaterThan(0);
    expect(ensureLiveTitleCounts).not.toHaveBeenCalled();
  });

  test("tools/call with Mcp-Name", async () => {
    const res = await POST(post(modernRequest("tools/call", { name: "translate_job_title", arguments: { title: "Bookkeeper" } }), modernHeaders("tools/call", "translate_job_title")));
    const { result } = await res.json();
    expect(result.resultType).toBe("complete");
    expect(result.structuredContent.family.id).toBe("accountant");
  });

  test("Mcp-Name in the base64 sentinel form is decoded", async () => {
    const encoded = `=?base64?${Buffer.from("list_role_families").toString("base64")}?=`;
    const res = await POST(post(modernRequest("tools/call", { name: "list_role_families", arguments: { limit: 1 } }), modernHeaders("tools/call", encoded)));
    expect(res.status).toBe(200);
    expect(decodeHeaderValue("plain")).toBe("plain");
  });

  test.each([
    ["missing MCP-Protocol-Version", { "Mcp-Method": "tools/list" }],
    ["header differs from _meta", { "MCP-Protocol-Version": "2025-11-25", "Mcp-Method": "tools/list" }],
    ["missing Mcp-Method", { "MCP-Protocol-Version": MODERN }],
    ["Mcp-Method differs", { "MCP-Protocol-Version": MODERN, "Mcp-Method": "server/discover" }],
  ])("%s -> 400 HeaderMismatch -32020", async (_label, headers) => {
    const res = await POST(post(modernRequest("tools/list"), headers));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe(-32020);
  });

  test("modern header with no _meta -> 400 -32020", async () => {
    const res = await POST(post({ jsonrpc: "2.0", id: 1, method: "tools/list" }, modernHeaders("tools/list")));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe(-32020);
  });

  test("tools/call without or with a different Mcp-Name -> 400 -32020", async () => {
    const body = modernRequest("tools/call", { name: "list_role_families", arguments: {} });
    for (const headers of [modernHeaders("tools/call"), modernHeaders("tools/call", "get_role_family")]) {
      const res = await POST(post(body, headers));
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe(-32020);
    }
  });

  test("unsupported version -> 400 UnsupportedProtocolVersion with supported list", async () => {
    const body = { jsonrpc: "2.0", id: 9, method: "tools/list", params: { _meta: { "io.modelcontextprotocol/protocolVersion": "2099-01-01" } } };
    const res = await POST(post(body, { "MCP-Protocol-Version": "2099-01-01", "Mcp-Method": "tools/list" }));
    expect(res.status).toBe(400);
    const { error } = await res.json();
    expect(error.code).toBe(-32022);
    expect(error.data).toEqual({ supported: expect.arrayContaining(["2026-07-28"]), requested: "2099-01-01" });
  });

  test("unknown method (and initialize, ping) -> 404 -32601", async () => {
    for (const method of ["resources/list", "initialize", "ping"]) {
      const res = await POST(post(modernRequest(method), modernHeaders(method)));
      expect(res.status).toBe(404);
      expect((await res.json()).error.code).toBe(-32601);
    }
  });

  test("session headers are ignored and never echoed", async () => {
    const res = await POST(post(modernRequest("tools/list"), { ...modernHeaders("tools/list"), "Mcp-Session-Id": "abc", "Last-Event-ID": "5" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("mcp-session-id")).toBeNull();
  });

  test("a notification -> 202", async () => {
    const res = await POST(post({ jsonrpc: "2.0", method: "notifications/cancelled", params: {} }, { "MCP-Protocol-Version": MODERN }));
    expect(res.status).toBe(202);
  });
});

describe("transport rules", () => {
  test("GET and DELETE -> 405 with Allow", async () => {
    for (const res of [GET(), DELETE()]) {
      expect(res.status).toBe(405);
      expect(res.headers.get("allow")).toBe("POST, OPTIONS");
    }
  });

  test("bad JSON -> 400 -32700", async () => {
    const res = await POST(post(null, {}, "{not json"));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe(-32700);
  });

  test("batches are rejected", async () => {
    const res = await POST(post([{ jsonrpc: "2.0", id: 1, method: "ping" }]));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe(-32600);
  });

  test("oversize body -> 413 with a clear message", async () => {
    const big = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "match_background", arguments: { background: "x".repeat(70_000) } } });
    const res = await POST(post(null, {}, big));
    expect(res.status).toBe(413);
    expect((await res.json()).error.message).toContain("64 KB");
  });

  test("a JSON-RPC response from the client is rejected", async () => {
    const res = await POST(post({ jsonrpc: "2.0", id: 1, result: {} }));
    expect(res.status).toBe(400);
  });

  test("Origin rule: absent, https and loopback http allowed; null, other schemes and plain http refused with 403", async () => {
    expect(isAllowedOrigin(null)).toBe(true);
    expect(isAllowedOrigin("https://claude.ai")).toBe(true);
    expect(isAllowedOrigin("http://localhost:6274")).toBe(true);
    expect(isAllowedOrigin("http://127.0.0.1:3000")).toBe(true);
    for (const bad of ["null", "http://evil.example", "file://", "chrome-extension://abc", "not a url"]) expect(isAllowedOrigin(bad)).toBe(false);
    const res = await POST(post({ jsonrpc: "2.0", id: 1, method: "ping" }, { Origin: "http://evil.example" }));
    expect(res.status).toBe(403);
    const ok = await POST(post({ jsonrpc: "2.0", id: 1, method: "ping" }, { Origin: "https://chatgpt.com" }));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("access-control-allow-origin")).toBe("*");
  });

  test("CORS preflight", async () => {
    const res = OPTIONS(new Request(URL_, { method: "OPTIONS", headers: { Origin: "https://example.com", "Access-Control-Request-Method": "POST" } }));
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("access-control-allow-methods")).toContain("POST");
    expect(res.headers.get("access-control-allow-headers")).toContain("MCP-Protocol-Version");
    expect(res.headers.get("access-control-allow-headers")).toContain("Mcp-Name");
    expect(OPTIONS(new Request(URL_, { method: "OPTIONS", headers: { Origin: "null" } })).status).toBe(403);
  });

  test("non-JSON content type -> 415; Accept without JSON -> 406", async () => {
    expect((await POST(post(null, { "Content-Type": "text/plain" }, "{}"))).status).toBe(415);
    expect((await POST(post({ jsonrpc: "2.0", id: 1, method: "ping" }, { Accept: "text/event-stream" }))).status).toBe(406);
  });

  test("rate limit: 429 with Retry-After once a client passes the limit", async () => {
    const deps = { ensureCounts: async () => undefined, limiter: createRateLimiter({ limit: 2, windowMs: 60_000 }) };
    const make = () => post({ jsonrpc: "2.0", id: 1, method: "ping" }, { "x-forwarded-for": "203.0.113.9" });
    expect((await handlePost(make(), deps)).status).toBe(200);
    expect((await handlePost(make(), deps)).status).toBe(200);
    const limited = await handlePost(make(), deps);
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
    const other = post({ jsonrpc: "2.0", id: 1, method: "ping" }, { "x-forwarded-for": "203.0.113.10" });
    expect((await handlePost(other, deps)).status).toBe(200);
  });

  test("unknown tool name is a protocol error, not a tool result", async () => {
    const body = await (await POST(post({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "delete_everything", arguments: {} } }))).json();
    expect(body.error.code).toBe(-32602);
  });
});
