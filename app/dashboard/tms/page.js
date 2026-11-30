/**
 * Operations dashboard (TMS).
 *
 * Server-rendered overview of the active company's freight operations:
 * load volume by status, tender pipeline, stop progress, and revenue vs.
 * carrier cost with the resulting margin. Every figure is read through the
 * server data layer, which attaches the verified company context — the
 * browser cannot influence the tenant scope.
 */

import Link from "next/link";
import { Panel, PanelHeader } from "@/components/ui";
import { EmptyState, ErrorState } from "@/components/states";
import { MetricCard } from "@/components/dashboard-metric";
import { getTmsDashboardServer, listLoadsServer, listExceptionsServer } from "@/lib/data.server";

export const metadata = {
  title: "Operations — FreightBrokerCMR",
};

const currency = (value) =>
  Number(value || 0).toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 });

function StatusBreakdown({ title, rows, emptyLabel }) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return (
    <Panel>
      <PanelHeader title={title} description={`${total} record${total === 1 ? "" : "s"} in the active company.`} />
      {rows.length === 0 ? (
        <EmptyState title="Nothing here yet" description={emptyLabel} />
      ) : (
        <ul className="divide-y divide-ink-850">
          {rows.map((row) => (
            <li key={row.status} className="flex items-center justify-between px-4 py-2.5 text-xs">
              <span className="font-mono text-[11px] uppercase tracking-wide text-mist-300">{row.status}</span>
              <span className="tabular-nums text-mist-100">{row.count}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export default async function OperationsPage() {
  let summary = null;
  let loads = [];
  let exceptions = [];
  let error = null;
  let errorCode = "TMS_DASHBOARD_UNAVAILABLE";

  try {
    const [summaryResult, loadsResult, exceptionList] = await Promise.all([
      getTmsDashboardServer(),
      listLoadsServer(),
      listExceptionsServer(),
    ]);
    summary = summaryResult;
    loads = loadsResult.loads;
    exceptions = exceptionList;
  } catch (cause) {
    error = cause instanceof Error ? cause.message : "Could not load operations data.";
    if (cause && typeof cause === "object" && "code" in cause && cause.code) {
      errorCode = String(cause.code);
    }
  }

  if (error) {
    const needsCompany = errorCode === "ACTIVE_COMPANY_REQUIRED";
    return (
      <Panel>
        <ErrorState
          title={needsCompany ? "Active company required" : "Operations data unavailable"}
          description={error}
          code={errorCode}
          action={
            <div className="flex flex-wrap items-center gap-3">
              {needsCompany ? (
                <Link
                  href="/dashboard/companies"
                  className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-500"
                >
                  Select or create a company
                </Link>
              ) : null}
              <Link href="/dashboard" className="text-xs text-brand-300 underline">
                Back to dashboard
              </Link>
            </div>
          }
        />
      </Panel>
    );
  }

  const marginTone =
    (summary?.marginPct ?? 0) >= 15 ? "pass" : (summary?.marginPct ?? 0) >= 5 ? "review" : "fail";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-mist-50">Operations</h1>
          <p className="mt-1 text-xs text-mist-400">
            Load status, tendering, stop progress and margin for the active company.
          </p>
        </div>
        <Link
          href="/dashboard/loads"
          className="rounded-md border border-ink-700 px-3 py-1.5 text-xs text-mist-200 hover:bg-ink-850 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
        >
          View loads
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard title="Loads" value={summary?.totalLoads ?? 0} tone="brand" />
        <MetricCard title="Revenue" value={currency(summary?.revenue)} tone="neutral" />
        <MetricCard title="Carrier cost" value={currency(summary?.cost)} tone="neutral" />
        <MetricCard
          title="Margin"
          value={currency(summary?.margin)}
          delta={summary ? `${summary.marginPct}%` : undefined}
          tone={marginTone}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <StatusBreakdown
          title="Loads by status"
          rows={summary?.loadsByStatus ?? []}
          emptyLabel="No loads in this company yet."
        />
        <StatusBreakdown
          title="Tenders by status"
          rows={summary?.tendersByStatus ?? []}
          emptyLabel="No tenders have been issued yet."
        />
        <StatusBreakdown
          title="Stops by status"
          rows={summary?.stopsByStatus ?? []}
          emptyLabel="No stops have been scheduled yet."
        />
      </div>

      <Panel>
        <PanelHeader
          title={`Needs attention (${exceptions.length})`}
          description="Unacknowledged exceptions and posted loads whose pickup window has passed."
        />
        {exceptions.length === 0 ? (
          <EmptyState
            title="Nothing needs attention"
            description="No open exceptions and no late pickups for this company."
          />
        ) : (
          <ul className="divide-y divide-ink-850">
            {exceptions.slice(0, 10).map((row) => (
              <li key={row.id} className="px-4 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-mist-100">
                    <Link
                      href={`/dashboard/loads/${row.loadId}/operations`}
                      className="font-mono text-[11px] text-brand-300 underline"
                    >
                      {row.loadNumber}
                    </Link>
                    <span className="ml-2 text-mist-400">{row.reasonLabel}</span>
                  </span>
                  <span className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-mist-300">
                    {row.severity}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-mist-500">{row.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel>
        <PanelHeader
          title="Loads"
          description="Open a load to manage stops, tenders, milestones and financials."
        />
        {loads.length === 0 ? (
          <EmptyState
            title="No loads"
            description="Create a load to start dispatching freight."
            action={
              <Link href="/dashboard/loads/create" className="text-xs text-brand-300 underline">
                Create a load
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-xs">
              <caption className="sr-only">Loads in the active company</caption>
              <thead>
                <tr className="border-b border-ink-800 text-[10px] uppercase tracking-wide text-mist-500">
                  <th scope="col" className="px-4 py-2 font-medium">Load</th>
                  <th scope="col" className="px-4 py-2 font-medium">Status</th>
                  <th scope="col" className="px-4 py-2 font-medium">Lane</th>
                  <th scope="col" className="px-4 py-2 font-medium">Equipment</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Operations</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-850">
                {loads.slice(0, 25).map((load) => (
                  <tr key={load.id ?? load._id} className="hover:bg-ink-850/50">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-mist-100">{load.loadNumber}</td>
                    <td className="px-4 py-2.5">
                      <span className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-mist-300">
                        {load.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-mist-300">
                      {load.origin?.city}, {load.origin?.state} → {load.destination?.city}, {load.destination?.state}
                    </td>
                    <td className="px-4 py-2.5 text-mist-300">{load.equipmentType}</td>
                    <td className="px-4 py-2.5 text-right">
                      <Link
                        href={`/dashboard/loads/${load.id ?? load._id}/operations`}
                        className="text-brand-300 underline hover:text-brand-200"
                      >
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}