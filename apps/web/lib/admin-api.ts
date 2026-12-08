import "server-only";

import type { NextRequest } from "next/server";
import { isAdminEmail } from "@/lib/admin-access";
import { getAuthSeed } from "@/lib/auth";
import { jsonError } from "@/lib/runtime";

/**
 * Guard for admin-only API routes: the same allowlist as the
 * `/dashboard/admin/*` pages (`isAdminEmail`, ADMIN_EMAIL_ALLOWLIST).
 * 401 when signed out, 403 when signed in but not an admin.
 */
export async function requireAdminApi(
  req: NextRequest | Request,
): Promise<{ ok: true; email: string } | { ok: false; response: Response }> {
  const seed = await getAuthSeed(req as NextRequest).catch(() => null);
  if (!seed?.userId) {
    return { ok: false, response: jsonError("UNAUTHENTICATED", "Sign in required", 401) };
  }
  if (!seed.email || !isAdminEmail(seed.email)) {
    return { ok: false, response: jsonError("FORBIDDEN", "Admin access required", 403) };
  }
  return { ok: true, email: seed.email };
}
