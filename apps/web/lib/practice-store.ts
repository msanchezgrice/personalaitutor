import "server-only";
import { getAuthSeed } from "@/lib/auth";
import { runtimeGetBillingAccessState } from "@/lib/runtime";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { type Work } from "./practice";

// Only the live Clerk session establishes ownership, never request parameters or headers.
export async function practiceUser() {
  const seed = await getAuthSeed();
  if (!seed?.userId) return null;
  const state = await runtimeGetBillingAccessState({ userId: seed.userId, seed });
  return state.profile ? { id: state.profile.id, paid: state.accessAllowed } : null;
}

const memory = new Map<string, Work[]>();
export async function practiceWork(id: string, item?: Work, remove = false) {
  if (process.env.PERSISTENCE_MODE === "memory") {
    const rows = memory.get(id) ?? [];
    if (!item) return rows;
    const rest = rows.filter((row) => row.role !== item.role || row.task !== item.task);
    memory.set(id, remove ? rest : [item, ...rest]);
    return memory.get(id)!;
  }
  const table = getSupabaseAdminClient().from("practice_work");
  if (item) {
    const scope = { learner_profile_id: id, role: item.role, task: item.task };
    const { error } = remove
      ? await table.delete().match(scope)
      : await table.upsert({ ...scope, body: item.text, updated_at: new Date().toISOString() });
    if (error) throw new Error("PRACTICE_WRITE");
    return [];
  }
  const { data, error } = await table
    .select("role,task,text:body")
    .eq("learner_profile_id", id)
    .order("updated_at", { ascending: false });
  if (error) throw new Error("PRACTICE_READ");
  return (data ?? []) as Work[];
}

export async function readPracticeRequest(req: Request) {
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    !["same-origin", "none", null].includes(req.headers.get("sec-fetch-site")) ||
    (req.headers.has("origin") && req.headers.get("origin") !== new URL(req.url).origin) ||
    Number(req.headers.get("content-length")) > 6000
  )
    return null;
  return req.json().catch(() => null);
}
