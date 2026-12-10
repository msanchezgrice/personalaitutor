import {
  CORS_ALLOW_HEADERS,
  DEFAULT_LEGACY_PROTOCOL_VERSION,
  LATEST_LEGACY_PROTOCOL_VERSION,
  LEGACY_PROTOCOL_VERSIONS,
  LIST_TTL_MS,
  MAX_BODY_BYTES,
  MCP_INSTRUCTIONS,
  MCP_SERVER_INFO,
  META_PROTOCOL_VERSION,
  META_SERVER_INFO,
  MODERN_PROTOCOL_VERSIONS,
  RPC_HEADER_MISMATCH,
  RPC_INTERNAL_ERROR,
  RPC_INVALID_PARAMS,
  RPC_INVALID_REQUEST,
  RPC_METHOD_NOT_FOUND,
  RPC_PARSE_ERROR,
  RPC_RATE_LIMITED,
  RPC_UNSUPPORTED_PROTOCOL_VERSION,
  SUPPORTED_PROTOCOL_VERSIONS,
} from "./constants";
import { clientKey, type RateLimiter } from "./rate-limit";
import { MCP_TOOLS, ToolNotFoundError, callTool } from "./tools";

/**
 * Hand-written, stateless Streamable HTTP transport for the public MCP server.
 * Serves two protocol eras on one endpoint (a "dual-era" server):
 *
 * - Modern, revision 2026-07-28: a request whose params carry
 *   `_meta["io.modelcontextprotocol/protocolVersion"]`, or whose
 *   MCP-Protocol-Version header names a modern version, or whose method is
 *   `server/discover`. Header/body checks per the transport page (400 +
 *   -32020 HeaderMismatch; 400 + -32022 UnsupportedProtocolVersion), unknown
 *   method 404 + -32601, `resultType: "complete"` on every result,
 *   `ttlMs` + `cacheScope: "public"` on server/discover and tools/list.
 * - Legacy, revisions 2025-03-26 .. 2025-11-25: `initialize` answers with the
 *   requested version when supported (else 2025-11-25), no session id is
 *   minted, `notifications/initialized` gets 202, `ping` answers `{}`.
 *   Unknown method: -32601 with HTTP 200 (that revision sets no status).
 *
 * Both eras: POST only (GET/DELETE 405 with Allow), single JSON responses
 * (never SSE), no JSON-RPC batches (removed in 2025-06-18), notifications get
 * 202 with an empty body, Mcp-Session-Id and Last-Event-ID are ignored.
 * Request bodies are never logged.
 */

export type McpDeps = {
  /** Loads the newest posting counts (ensureLiveTitleCounts). Called before tools/call only. */
  ensureCounts: () => Promise<unknown>;
  limiter: RateLimiter;
};

type JsonRpcId = string | number;
type JsonRpcRequest = { jsonrpc: "2.0"; id?: JsonRpcId; method: string; params?: Record<string, unknown> };

const ALLOW = "POST, OPTIONS";

export function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": ALLOW,
    "Access-Control-Allow-Headers": CORS_ALLOW_HEADERS,
    "Access-Control-Expose-Headers": "Retry-After",
    "Access-Control-Max-Age": "86400",
  };
}

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...corsHeaders(), ...extra },
  });
}

function rpcError(id: JsonRpcId | null, code: number, message: string, data?: unknown) {
  return { jsonrpc: "2.0" as const, id, error: data === undefined ? { code, message } : { code, message, data } };
}

/** JSON-RPC error with no id (allowed for transport-level rejections). */
function rpcErrorNoId(code: number, message: string) {
  return { jsonrpc: "2.0" as const, error: { code, message } };
}

const errorResponse = (status: number, id: JsonRpcId | null, code: number, message: string, data?: unknown, extra: Record<string, string> = {}) =>
  json(rpcError(id, code, message, data), status, extra);

// ---------------------------------------------------------------------------
// Origin
// ---------------------------------------------------------------------------

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Origin rule for a public, credential-free server. The data is public and no
 * cookie or session is read, so a cross-site page gains nothing it could not
 * fetch itself; the check exists to refuse opaque and odd origins. Valid: no
 * Origin header (server-to-server clients, CLIs), any https:// origin, and
 * http:// on a loopback host (local tools such as MCP Inspector). Invalid
 * (403): "null", malformed values, any other scheme, plain http on other hosts.
 */
export function isAllowedOrigin(origin: string | null): boolean {
  if (origin === null) return true;
  const value = origin.trim();
  if (!value || value === "null") return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.origin === "null" || url.origin !== value.replace(/\/$/, "").toLowerCase()) return false;
  if (url.protocol === "https:") return true;
  return url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname);
}

// ---------------------------------------------------------------------------
// Headers
// ---------------------------------------------------------------------------

const MODERN = new Set<string>(MODERN_PROTOCOL_VERSIONS);
const LEGACY = new Set<string>(LEGACY_PROTOCOL_VERSIONS);

/** Decodes the `=?base64?...?=` sentinel used for non-ASCII Mcp-Name values. Null when malformed. */
export function decodeHeaderValue(value: string): string | null {
  const match = /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/.exec(value);
  if (!match) return /^[\x20-\x7e\t]*$/.test(value) ? value : null;
  try {
    return Buffer.from(match[1]!, "base64").toString("utf8");
  } catch {
    return null;
  }
}

function acceptsJson(accept: string | null): boolean {
  if (!accept || !accept.trim()) return true;
  return accept
    .split(",")
    .map((part) => part.split(";")[0]!.trim().toLowerCase())
    .some((type) => type === "application/json" || type === "application/*" || type === "*/*");
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

function toolList(modern: boolean) {
  const tools = MCP_TOOLS.map((tool) => ({
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema: tool.inputSchema,
    outputSchema: tool.outputSchema,
    annotations: tool.annotations,
  }));
  return modern ? { resultType: "complete", tools, ttlMs: LIST_TTL_MS, cacheScope: "public", _meta: serverMeta() } : { tools };
}

const serverMeta = () => ({ [META_SERVER_INFO]: { ...MCP_SERVER_INFO } });

function discoverResult() {
  return {
    resultType: "complete",
    supportedVersions: [...SUPPORTED_PROTOCOL_VERSIONS],
    capabilities: { tools: {} },
    _meta: serverMeta(),
    instructions: MCP_INSTRUCTIONS,
    ttlMs: LIST_TTL_MS,
    cacheScope: "public",
  };
}

function initializeResult(requested: unknown) {
  const protocolVersion = typeof requested === "string" && LEGACY.has(requested) ? requested : LATEST_LEGACY_PROTOCOL_VERSION;
  return {
    protocolVersion,
    capabilities: { tools: { listChanged: false } },
    serverInfo: { ...MCP_SERVER_INFO },
    instructions: MCP_INSTRUCTIONS,
  };
}

// ---------------------------------------------------------------------------
// Body
// ---------------------------------------------------------------------------

async function readBody(req: Request): Promise<{ ok: true; text: string } | { ok: false; response: Response }> {
  const declared = Number(req.headers.get("content-length"));
  const tooLarge = () =>
    errorResponse(413, null, RPC_INVALID_REQUEST, `Request body is larger than ${MAX_BODY_BYTES / 1024} KB. Send one JSON-RPC message per request.`);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return { ok: false, response: tooLarge() };
  if (!req.body) return { ok: true, text: "" };
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => undefined);
      return { ok: false, response: tooLarge() };
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    all.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(all) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

export function handleOptions(req: Request): Response {
  if (!isAllowedOrigin(req.headers.get("origin"))) return json(rpcErrorNoId(RPC_INVALID_REQUEST, "Origin not allowed"), 403);
  return new Response(null, { status: 204, headers: corsHeaders() });
}

/** GET and DELETE: no SSE stream and no sessions. */
export function handleMethodNotAllowed(): Response {
  return json(
    rpcErrorNoId(RPC_INVALID_REQUEST, "Method not allowed. This MCP endpoint accepts POST only (stateless Streamable HTTP). See https://www.myaiskilltutor.com/mcp."),
    405,
    { Allow: ALLOW },
  );
}

export async function handlePost(req: Request, deps: McpDeps): Promise<Response> {
  if (!isAllowedOrigin(req.headers.get("origin"))) return json(rpcErrorNoId(RPC_INVALID_REQUEST, "Origin not allowed"), 403);

  const decision = deps.limiter.check(clientKey(req));
  if (!decision.allowed) {
    return errorResponse(429, null, RPC_RATE_LIMITED, `Too many requests. Try again in ${decision.retryAfterSeconds} seconds.`, undefined, {
      "Retry-After": String(decision.retryAfterSeconds),
    });
  }

  const contentType = req.headers.get("content-type");
  if (contentType && !/application\/(?:[\w.+-]+\+)?json/i.test(contentType)) {
    return errorResponse(415, null, RPC_INVALID_REQUEST, "Content-Type must be application/json.");
  }
  if (!acceptsJson(req.headers.get("accept"))) {
    return errorResponse(406, null, RPC_INVALID_REQUEST, "This server answers with application/json; include it in the Accept header.");
  }

  const body = await readBody(req);
  if (!body.ok) return body.response;

  let message: unknown;
  try {
    message = JSON.parse(body.text);
  } catch {
    return errorResponse(400, null, RPC_PARSE_ERROR, "Parse error: the body is not valid JSON.");
  }
  if (Array.isArray(message)) {
    return errorResponse(400, null, RPC_INVALID_REQUEST, "JSON-RPC batches are not supported. Send one message per POST.");
  }
  if (!isRecord(message) || message.jsonrpc !== "2.0") {
    return errorResponse(400, null, RPC_INVALID_REQUEST, "Invalid request: expected a JSON-RPC 2.0 object.");
  }
  const hasId = "id" in message;
  const id = message.id;
  if (hasId && !(typeof id === "string" || (typeof id === "number" && Number.isFinite(id)))) {
    return errorResponse(400, null, RPC_INVALID_REQUEST, "Invalid request: id must be a string or a number.");
  }
  if (typeof message.method !== "string" || !message.method) {
    // A JSON-RPC response (result/error) from the client, or no method at all.
    return errorResponse(400, (hasId ? id : null) as JsonRpcId | null, RPC_INVALID_REQUEST, "Invalid request: method is required. Clients must not send JSON-RPC responses.");
  }
  if (message.params !== undefined && !isRecord(message.params)) {
    return errorResponse(400, (hasId ? id : null) as JsonRpcId | null, RPC_INVALID_PARAMS, "Invalid params: params must be an object.");
  }
  const request = message as JsonRpcRequest;

  // Notifications: accepted with 202 and no body, in either era.
  if (!hasId) return new Response(null, { status: 202, headers: corsHeaders() });

  const requestId = id as JsonRpcId;
  const params = request.params ?? {};
  const meta = isRecord(params._meta) ? params._meta : null;
  const metaVersion = meta && typeof meta[META_PROTOCOL_VERSION] === "string" ? (meta[META_PROTOCOL_VERSION] as string) : null;
  const headerVersion = req.headers.get("mcp-protocol-version")?.trim() || null;
  const modern = metaVersion !== null || (headerVersion !== null && MODERN.has(headerVersion)) || request.method === "server/discover";

  if (modern) {
    if (!headerVersion) return errorResponse(400, requestId, RPC_HEADER_MISMATCH, "Header mismatch: the MCP-Protocol-Version header is required.");
    if (metaVersion === null) {
      return errorResponse(400, requestId, RPC_HEADER_MISMATCH, `Header mismatch: params._meta["${META_PROTOCOL_VERSION}"] is required and must equal the MCP-Protocol-Version header.`);
    }
    if (headerVersion !== metaVersion) {
      return errorResponse(400, requestId, RPC_HEADER_MISMATCH, `Header mismatch: MCP-Protocol-Version header value '${headerVersion}' does not match body value '${metaVersion}'.`);
    }
    if (!MODERN.has(metaVersion)) {
      return errorResponse(400, requestId, RPC_UNSUPPORTED_PROTOCOL_VERSION, "Unsupported protocol version", {
        supported: [...SUPPORTED_PROTOCOL_VERSIONS],
        requested: metaVersion,
      });
    }
    const methodHeader = req.headers.get("mcp-method");
    if (methodHeader === null) return errorResponse(400, requestId, RPC_HEADER_MISMATCH, "Header mismatch: the Mcp-Method header is required.");
    if (methodHeader !== request.method) {
      return errorResponse(400, requestId, RPC_HEADER_MISMATCH, `Header mismatch: Mcp-Method header value '${methodHeader}' does not match body value '${request.method}'.`);
    }
    if (request.method === "tools/call") {
      const rawName = req.headers.get("mcp-name");
      if (rawName === null) return errorResponse(400, requestId, RPC_HEADER_MISMATCH, "Header mismatch: the Mcp-Name header is required for tools/call.");
      const name = decodeHeaderValue(rawName);
      if (name === null) return errorResponse(400, requestId, RPC_HEADER_MISMATCH, "Header mismatch: the Mcp-Name header has invalid characters.");
      if (name !== params.name) {
        return errorResponse(400, requestId, RPC_HEADER_MISMATCH, `Header mismatch: Mcp-Name header value '${name}' does not match body value '${String(params.name)}'.`);
      }
    }
  } else {
    const version = headerVersion ?? DEFAULT_LEGACY_PROTOCOL_VERSION;
    if (!LEGACY.has(version) && request.method !== "initialize") {
      return errorResponse(400, requestId, RPC_UNSUPPORTED_PROTOCOL_VERSION, "Unsupported protocol version", {
        supported: [...SUPPORTED_PROTOCOL_VERSIONS],
        requested: version,
      });
    }
  }

  const reply = (result: Record<string, unknown>) => json({ jsonrpc: "2.0", id: requestId, result });
  const notFound = () =>
    errorResponse(modern ? 404 : 200, requestId, RPC_METHOD_NOT_FOUND, `Method not found: ${request.method}`);

  switch (request.method) {
    case "initialize":
      return modern ? notFound() : reply(initializeResult(params.protocolVersion));
    case "ping":
      return modern ? notFound() : reply({});
    case "server/discover":
      return reply(discoverResult());
    case "tools/list":
      return reply(toolList(modern));
    case "tools/call": {
      if (typeof params.name !== "string") return errorResponse(modern ? 400 : 200, requestId, RPC_INVALID_PARAMS, "Invalid params: name (the tool name) is required.");
      if (params.arguments !== undefined && !isRecord(params.arguments)) {
        return errorResponse(modern ? 400 : 200, requestId, RPC_INVALID_PARAMS, "Invalid params: arguments must be an object.");
      }
      try {
        await deps.ensureCounts();
      } catch {
        // ensureLiveTitleCounts never throws; the bundled snapshot is used if it does.
      }
      try {
        const result = callTool(params.name, params.arguments ?? {});
        return reply(modern ? { resultType: "complete", ...result, _meta: serverMeta() } : { ...result });
      } catch (error) {
        if (error instanceof ToolNotFoundError) {
          return errorResponse(modern ? 400 : 200, requestId, RPC_INVALID_PARAMS, `Unknown tool: ${params.name}. Call tools/list for the five tool names.`);
        }
        return errorResponse(500, requestId, RPC_INTERNAL_ERROR, "Internal error while running the tool. Try again.");
      }
    }
    default:
      return notFound();
  }
}
