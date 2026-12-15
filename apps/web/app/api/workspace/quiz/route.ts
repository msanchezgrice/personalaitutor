import { z } from "zod";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { member, ownerMap, reply, requestData } from "@/lib/workspace-server";
import { privateQuiz, submittedQuiz } from "@/lib/workspace-onboarding";

// Uploads and learners returning to an existing map can take or revise the quiz
// without generating another map. A shared URL alone never grants write access.
const revision = z.object({ quiz: submittedQuiz, mapPath: z.string().max(250) }).strict();
export async function POST(req: Request) {
  try {
    const parsed = revision.safeParse(await requestData(req, 6000));
    if (!parsed.success) return reply({ error: "Check your answers and try again." }, 400);
    const record = await ownerMap((await member())?.id);
    if (!record?.map || parsed.data.mapPath !== "/map/" + encodeURIComponent(record.token))
      return reply({ error: "Reopen your own map before updating it." }, 403);
    const db = getSupabaseAdminClient().from("career_maps");
    const { data, error } = await db.select("workspace_onboarding").eq("id", record.id).single();
    if (error || !data) throw new Error("Read failed");
    const result = await db.update({
      workspace_onboarding: { ...data.workspace_onboarding, quiz: privateQuiz(parsed.data.quiz) },
    }).eq("id", record.id).select("id").single();
    if (result.error || !result.data) throw new Error("Write failed");
    return reply({ saved: true });
  } catch {
    return reply({ error: "Couldn’t save your answers. Try again." }, 503);
  }
}
