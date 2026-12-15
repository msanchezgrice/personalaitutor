import { z } from "zod";
import { FOUNDATION_MODULES, getCurriculumTrack, getCareerMapTitle, SHARED_BUILD_MODULES } from "@aitutor/shared";
import { member, ownerMap, requestData, reply, scopeFor } from "@/lib/workspace-server";
import { hasDraft, workspaceSchema, learnerMatch, publicSnapshot } from "@/lib/workspace";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try {
    const search = new URL(req.url).searchParams,
      role = search.get("course");
    if (role) {
      const title = getCareerMapTitle(role);
      const track = getCurriculumTrack(title?.careerPathId) || getCurriculumTrack("operations")!;
      return reply({
        title: title?.title,
        domain: track.coreSkillDomain,
        modules: [...FOUNDATION_MODULES, ...track.workflow, track.capstone, ...SHARED_BUILD_MODULES],
      });
    }
    const user = await member(),
      db = getSupabaseAdminClient();
    const [record, cloud, usage] = await Promise.all([
      ownerMap(user?.id),
      user
        ? db
            .from("learner_workspaces")
            .select("revision,work,published_handle,reminders_from")
            .eq("learner_profile_id", user.id)
            .maybeSingle()
        : null,
      db
        .from("workspace_usage")
        .select("units")
        .eq("scope", scopeFor(req, user))
        .eq("day", new Date().toISOString().slice(0, 10))
        .maybeSingle(),
    ]);
    if (cloud?.error || usage.error) throw new Error("Read failed");
    const row = cloud?.data;
    const quiz = record?.onboarding?.quiz;
    return reply({
      user: user ? { name: user.name, paid: user.paid, handle: user.handle, id: user.id } : null,
      work: row?.work ?? null,
      revision: row?.revision ?? 0,
      live: row?.published_handle ?? null,
      reminders: !!row?.reminders_from,
      used: usage.data?.units || 0,
      roles: record?.map ? learnerMatch(record.map, {
        background: record.inputText, years: record.onboarding?.years, examples: record.onboarding?.examples,
      }) : [],
      preferences: quiz && { goal: quiz.goal, focus: quiz.focus, answers: quiz.skipped ? [] : quiz.answers.map(a => a.level) },
      mapPath: record?.map ? "/map/" + encodeURIComponent(record.token) : null,
    });
  } catch {
    return reply({ error: "Could not load your workspace. Please retry." }, 503);
  }
}
const edits = z.object({
  action: z.enum(["save", "publish", "unpublish", "domain", "verification", "unsubscribe"]),
  revision: z.number().int().nonnegative(),
  work: workspaceSchema.optional(),
});
export async function POST(req: Request) {
  try {
    const parsed = edits.safeParse(await requestData(req));
    if (!parsed.success) return reply({ error: "Check the size of your project and try again." }, 400);
    const user = await member();
    if (!user) return reply({ error: "Sign in to save this to your account." }, 401);
    const { action, revision, work } = parsed.data;
    const db = getSupabaseAdminClient(),
      filter = { learner_profile_id: user.id };
    if (action === "domain" || action === "verification") {
      if (!user.paid) return reply({ error: "Plan required." }, 402);
      const row = await db.from("learner_workspaces").select("published_handle,work").match(filter).single();
      if (
        row.error ||
        !(action === "domain"
          ? row.data.published_handle
          : workspaceSchema.parse(row.data.work).items.some((i) => i.included && hasDraft(i) && i.notes.length))
      )
        return reply({ error: "Finish the project requirements first." }, 409);
      const { error } = await db
        .from("workspace_requests")
        .upsert({ ...filter, feature: action }, { ignoreDuplicates: true });
      if (error) throw error;
      return reply({ ok: true });
    }
    if (action === "unsubscribe" || action === "unpublish") {
      const { error } = await db
        .from("learner_workspaces")
        .update(
          action === "unsubscribe"
            ? { reminders_from: null }
            : { public_work: null, published_handle: null, published_at: null },
        )
        .match(filter);
      if (error) throw error;
      return reply({ ok: true });
    }
    if (!work) return reply({ error: "No work to save." }, 400);
    const isPublic = action === "publish",
      snapshot = publicSnapshot(work);
    if (isPublic && (!snapshot.items.length || !snapshot.name || !user.handle))
      return reply({ error: "Choose a name and at least one completed draft." }, 400);
    const now = new Date().toISOString();
    const data = {
      work,
      revision: revision + 1,
      updated_at: now,
      ...(isPublic ? { published_at: now, public_work: snapshot, published_handle: user.handle } : {}),
    };
    const table = db.from("learner_workspaces");
    const result = await (
      revision ? table.update(data).match({ ...filter, revision }) : table.insert({ ...filter, ...data })
    )
      .select("revision,published_handle")
      .maybeSingle();
    if (result.error && result.error.code !== "23505") throw result.error;
    if (!result.data)
      return reply({ error: "Another tab saved newer work. Copy your edits before reloading." }, 409);
    return reply({ ok: true, revision: result.data.revision, live: result.data.published_handle });
  } catch {
    return reply({ error: "Save failed. Your editor is still open. Try again." }, 503);
  }
}
