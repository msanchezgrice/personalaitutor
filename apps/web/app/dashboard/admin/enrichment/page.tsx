import Link from "next/link";
import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { buildDashboardRuntimeBootstrap, getDashboardServerState } from "@/app/dashboard/_lib";
import { formatDateTime } from "@/app/dashboard/admin/signups/view-helpers";
import { AdminEnrichmentOptoutForm } from "@/components/admin-enrichment-optout-form";
import { AdminEnrichmentSummary, enrichmentCityState } from "@/components/admin-enrichment-summary";
import { AdminSectionNav } from "@/components/admin-section-nav";
import { DashboardShell } from "@/components/dashboard-runtime-shell";
import { listContactEnrichments } from "@/lib/enrichment/store";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const PAGE_SIZE = 100;

function readPage(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

/** ADMIN ONLY. Contact enrichments, newest first. No raw JSON on the page; each row links to an admin-only download. */
export default async function DashboardAdminEnrichmentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const state = await getDashboardServerState({ summaryScope: "lean" });

  if (!state.seed?.userId) {
    redirect("/sign-in" as Route);
  }
  if (!state.isAdmin) {
    notFound();
  }

  const page = readPage(params.page);
  const { rows, total } = await listContactEnrichments({ page, pageSize: PAGE_SIZE });
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <DashboardShell
      activeTab="activity"
      headerTitle={(
        <span className="flex items-center gap-3">
          <i className="fa-solid fa-address-card text-emerald-400"></i> Contact Enrichment
        </span>
      )}
      headerSubtitle="Admin only. EnformionGO Person Search results for saved-map emails and new accounts."
      operatorToolsHref={state.operatorToolsUrl}
      billingPortalEnabled={Boolean(state.billing.subscription)}
      runtimeBootstrap={buildDashboardRuntimeBootstrap(state)}
      initialUser={{
        name: state.user?.name ?? state.seed?.name ?? "Operator",
        headline: state.user?.headline ?? "Operator",
        avatarUrl: state.user?.avatarUrl ?? state.seed?.avatarUrl ?? null,
        publicProfileUrl: state.publicProfileUrl,
        levelLabel: "Operator",
        levelSubtitle: "Growth + support console",
        levelProgressPct: 100,
        levelProgressText: "Access granted",
      }}
      decor={<div className="absolute top-0 right-1/4 h-[260px] w-[420px] bg-emerald-500/10 blur-[120px] pointer-events-none"></div>}
    >
      <div className="mx-auto w-full max-w-7xl space-y-8 p-10 pb-24">
        <section className="glass rounded-2xl border border-white/10 p-6 md:p-8 space-y-6">
          <AdminSectionNav active="enrichment" />
          <div>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.18em] text-gray-400">Opt-out requests</h2>
            <AdminEnrichmentOptoutForm />
          </div>
        </section>

        <section className="glass rounded-2xl border border-white/10 p-6 md:p-8">
          <div className="mb-4 flex items-center justify-between text-sm text-gray-400">
            <span>{total} record{total === 1 ? "" : "s"}</span>
            <span>Page {page} of {pageCount}</span>
          </div>
          {rows.length === 0 ? (
            <p className="text-sm text-gray-400">No enrichments yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-[0.14em] text-gray-500">
                  <tr>
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 pr-4">Email</th>
                    <th className="py-2 pr-4">Source</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Name</th>
                    <th className="py-2 pr-4">City / state</th>
                    <th className="py-2 pr-4">Phones</th>
                    <th className="py-2 pr-4">Relatives</th>
                    <th className="py-2">Raw</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-t border-white/5 align-top">
                      <td className="py-3 pr-4 whitespace-nowrap text-gray-300">{formatDateTime(row.createdAt)}</td>
                      <td className="py-3 pr-4 text-white">
                        <details>
                          <summary className="cursor-pointer">{row.email}</summary>
                          <div className="mt-3 rounded-xl border border-white/10 bg-black/30 p-4">
                            {row.error ? <p className="mb-3 text-xs text-amber-300">Error: {row.error}</p> : null}
                            <AdminEnrichmentSummary summary={row.summary} />
                          </div>
                        </details>
                      </td>
                      <td className="py-3 pr-4 text-gray-300">{row.source === "signup" ? "Account" : "Career map"}</td>
                      <td className="py-3 pr-4 text-gray-300">{row.status}</td>
                      <td className="py-3 pr-4 text-gray-200">{row.summary?.fullName ?? "—"}</td>
                      <td className="py-3 pr-4 text-gray-300">{enrichmentCityState(row.summary)}</td>
                      <td className="py-3 pr-4 text-gray-300">{row.summary?.phones.length ?? 0}</td>
                      <td className="py-3 pr-4 text-gray-300">{row.summary?.relatives.length ?? 0}</td>
                      <td className="py-3 whitespace-nowrap">
                        {row.status === "found" || row.status === "not_found" || row.status === "error" ? (
                          <a href={`/api/admin/enrichment/${row.id}/raw`} className="text-emerald-300 underline" download>
                            Download raw JSON
                          </a>
                        ) : (
                          <span className="text-gray-500">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pageCount > 1 ? (
            <nav className="mt-6 flex gap-3" aria-label="Pages">
              {page > 1 ? (
                <Link href={`/dashboard/admin/enrichment?page=${page - 1}` as Route} className="btn btn-secondary px-4 py-2 text-xs">
                  Newer
                </Link>
              ) : null}
              {page < pageCount ? (
                <Link href={`/dashboard/admin/enrichment?page=${page + 1}` as Route} className="btn btn-secondary px-4 py-2 text-xs">
                  Older
                </Link>
              ) : null}
            </nav>
          ) : null}
        </section>
      </div>
    </DashboardShell>
  );
}
