import { notFound } from "next/navigation";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { PortfolioView } from "@/app/workspace/portfolio";
import "@/app/workspace/workspace.css";
export const dynamic = "force-dynamic";
export const metadata = { title: "Selected work | My AI Skill Tutor", robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  if (!/^[a-z0-9_-]{1,100}$/i.test(handle)) notFound();
  const { data, error } = await getSupabaseAdminClient()
    .from("learner_workspaces")
    .select("public_work")
    .eq("published_handle", handle)
    .maybeSingle();
  if (error) throw new Error("Portfolio unavailable");
  if (!data?.public_work) notFound();
  return (
    <main className="ws">
      <div className="container stack wide" style={{ paddingBlock: 44, maxWidth: 1060 }}>
        <PortfolioView data={data.public_work} />
        <a className="link" href="/">
          Made with My AI Skill Tutor ↗
        </a>
      </div>
    </main>
  );
}
