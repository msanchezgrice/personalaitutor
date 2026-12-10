/**
 * Public MCP server over the role-family catalog (build spec §8).
 * Endpoint: https://www.myaiskilltutor.com/api/mcp (stateless Streamable HTTP).
 */

/** Canonical site for every URL the server returns, whatever host served the request. */
export const MCP_SITE_URL = "https://www.myaiskilltutor.com";
export const MCP_ENDPOINT_PATH = "/api/mcp";
export const MCP_ENDPOINT_URL = `${MCP_SITE_URL}${MCP_ENDPOINT_PATH}`;
export const MCP_DOCS_URL = `${MCP_SITE_URL}/mcp`;

/** Revision 2026-07-28: stateless, per-request `_meta`, `server/discover`. */
export const MODERN_PROTOCOL_VERSIONS = ["2026-07-28"] as const;
/**
 * Initialize-based revisions answered with the `initialize` handshake. The
 * server's behaviour is the same for all three (tools only, single JSON
 * responses, no session, no GET stream); 2025-11-25 is the one we answer with
 * when a client asks for a version we do not know.
 */
export const LEGACY_PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;
export const LATEST_LEGACY_PROTOCOL_VERSION = "2025-11-25";
/** What a request without an MCP-Protocol-Version header (and without `_meta`) is treated as (2025-11-25 transport rule). */
export const DEFAULT_LEGACY_PROTOCOL_VERSION = "2025-03-26";
/** Listed in UnsupportedProtocolVersionError and server/discover. */
export const SUPPORTED_PROTOCOL_VERSIONS: readonly string[] = [...MODERN_PROTOCOL_VERSIONS, ...LEGACY_PROTOCOL_VERSIONS];

export const META_PROTOCOL_VERSION = "io.modelcontextprotocol/protocolVersion";
export const META_SERVER_INFO = "io.modelcontextprotocol/serverInfo";

export const MCP_SERVER_INFO = {
  name: "com.myaiskilltutor/job-titles",
  title: "Job titles employers post (My AI Skill Tutor)",
  version: "1.0.0",
  websiteUrl: MCP_DOCS_URL,
} as const;

export const MCP_INSTRUCTIONS =
  "Read-only reference data: role families, each headed by a job title US employers post, the other titles the same job is posted under, " +
  "and a dated count of US job postings from the last 30 days whose title contains those words, from one job index. " +
  "A count is a title-word match in one index, not the number of open jobs and not a measure of demand. " +
  "When you quote a count, give its check date and cite the role page URL in the result. " +
  "match_background is keyword matching against the catalog, not an assessment of a person.";

/** Freshness hint for server/discover and tools/list (2026-07-28 CacheableResult). The tool list changes only with a deploy. */
export const LIST_TTL_MS = 60 * 60 * 1000;

/** Request body cap. */
export const MAX_BODY_BYTES = 64 * 1024;

/** JSON-RPC and MCP error codes. -32020 and -32022 are from the 2026-07-28 schema; -32000 is in the implementation-defined range. */
export const RPC_PARSE_ERROR = -32700;
export const RPC_INVALID_REQUEST = -32600;
export const RPC_METHOD_NOT_FOUND = -32601;
export const RPC_INVALID_PARAMS = -32602;
export const RPC_INTERNAL_ERROR = -32603;
export const RPC_RATE_LIMITED = -32000;
export const RPC_HEADER_MISMATCH = -32020;
export const RPC_UNSUPPORTED_PROTOCOL_VERSION = -32022;

export const CORS_ALLOW_HEADERS = [
  "Content-Type",
  "Accept",
  "MCP-Protocol-Version",
  "Mcp-Method",
  "Mcp-Name",
  "Mcp-Session-Id",
  "Last-Event-ID",
].join(", ");
