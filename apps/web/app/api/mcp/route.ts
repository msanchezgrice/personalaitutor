import { ensureLiveTitleCounts } from "@/lib/career-catalog/live-counts";
import { handleMethodNotAllowed, handleOptions, handlePost } from "@/lib/mcp/protocol";
import { createRateLimiter } from "@/lib/mcp/rate-limit";

/**
 * Public, read-only MCP server over the role-family catalog (build spec §8).
 * Stateless Streamable HTTP; serves protocol revisions 2026-07-28 and
 * 2025-11-25 (plus 2025-06-18 and 2025-03-26 through initialize). Docs: /mcp.
 * No account, no key, nothing a caller sends is stored or logged.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** One limiter per server instance (in memory; see lib/mcp/rate-limit.ts). */
const limiter = createRateLimiter();

export async function POST(req: Request) {
  return handlePost(req, { ensureCounts: ensureLiveTitleCounts, limiter });
}

export function OPTIONS(req: Request) {
  return handleOptions(req);
}

export function GET() {
  return handleMethodNotAllowed();
}

export function DELETE() {
  return handleMethodNotAllowed();
}
