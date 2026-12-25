"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DataTable, Panel, PanelHeader, StatusBadge } from "@/components/ui";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";

const PAGE_SIZE = 25;
const HEADERS = [
  { label: "Carrier" },
  { label: "DOT / MC" },
  { label: "Authority" },
  { label: "Safety" },
  { label: "Vetting" },
];

export function CarrierDirectory({ demoMode = false, canCreate = false, companyId = null }) {
  const [carriers, setCarriers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
  const [loadedKey, setLoadedKey] = useState(null);
  const [error, setError] = useState(null);
  const [draftQuery, setDraftQuery] = useState("");
  const [filters, setFilters] = useState({ query: "", authorityStatus: "", overallStatus: "" });
  const [sortBy, setSortBy] = useState("legalName");
  const [sortOrder, setSortOrder] = useState("asc");
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);

  // Apply typed search after a short idle period; the Search button still submits immediately.
  useEffect(() => {
    const timer = setTimeout(() => {
      const query = draftQuery.trim();
      setFilters((current) => current.query === query ? current : { ...current, query });
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [draftQuery]);

  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE), sortBy, sortOrder });
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  const queryString = params.toString();
  const requestKey = `${companyId || (demoMode ? "demo" : "none")}:${queryString}`;
  const loading = loadedKey !== requestKey;
  const visibleError = error?.requestKey === requestKey ? error : null;

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/carriers?${queryString}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) {
          const requestError = new Error(result.error || "Could not load carriers.");
          requestError.code = result.code;
          throw requestError;
        }
        if (controller.signal.aborted) return;
        setCarriers(result.carriers || []);
        setPagination({
          ...(result.pagination || { page: 1, limit: PAGE_SIZE, total: result.count || 0, totalPages: 1 }),
          requestKey,
        });
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((requestError) => {
        if (requestError.name !== "AbortError" && !controller.signal.aborted) {
          setError({ message: requestError.message, code: requestError.code, requestKey });
          setCarriers([]);
          setLoadedKey(requestKey);
        }
      });

    return () => controller.abort();
  }, [requestKey, queryString, retryKey]);

  const applyFilters = (event) => {
    event.preventDefault();
    setPage(1);
    setFilters((current) => ({ ...current, query: draftQuery.trim() }));
  };

  return (
    <div className="space-y-5">
      <Panel>
        <PanelHeader
          title="Carrier directory"
          description="Search and review carriers in the active company."
          action={canCreate && !demoMode ? (
            <Link href="/dashboard/carriers/new" className="inline-flex items-center gap-2 rounded-md bg-brand-500 px-3 py-2 text-xs font-semibold text-ink-950 hover:bg-brand-400">
              <span aria-hidden="true">+</span> Add carrier
            </Link>
          ) : null}
        />
        <form onSubmit={applyFilters} className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(220px,1fr)_170px_170px_180px_auto] lg:items-end">
          <div>
            <label htmlFor="carrier-search" className="mb-1 block text-[11px] font-medium uppercase text-mist-500">Search</label>
            <input
              id="carrier-search"
              value={draftQuery}
              onChange={(event) => setDraftQuery(event.target.value)}
              placeholder="Name, DBA, DOT or MC"
              className="w-full rounded-md border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-600 focus:border-brand-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="authority-filter" className="mb-1 block text-[11px] font-medium uppercase text-mist-500">Authority</label>
            <select id="authority-filter" value={filters.authorityStatus} onChange={(event) => { setPage(1); setFilters((current) => ({ ...current, authorityStatus: event.target.value })); }} className="w-full rounded-md border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-mist-100">
              <option value="">All authority statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="PENDING">Pending</option>
              <option value="INACTIVE">Inactive</option>
              <option value="REVOKED">Revoked</option>
            </select>
          </div>
          <div>
            <label htmlFor="vetting-filter" className="mb-1 block text-[11px] font-medium uppercase text-mist-500">Vetting</label>
            <select id="vetting-filter" value={filters.overallStatus} onChange={(event) => { setPage(1); setFilters((current) => ({ ...current, overallStatus: event.target.value })); }} className="w-full rounded-md border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-mist-100">
              <option value="">All vetting states</option>
              <option value="PASS">Pass</option>
              <option value="FAIL">Fail</option>
              <option value="NEEDS_REVIEW">Needs review</option>
              <option value="UNKNOWN">Unknown</option>
            </select>
          </div>
          <div>
            <label htmlFor="carrier-sort" className="mb-1 block text-[11px] font-medium uppercase text-mist-500">Sort by</label>
            <select id="carrier-sort" value={`${sortBy}:${sortOrder}`} onChange={(event) => { const [field, order] = event.target.value.split(":"); setSortBy(field); setSortOrder(order); setPage(1); }} className="w-full rounded-md border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-mist-100">
              <option value="legalName:asc">Name A to Z</option>
              <option value="legalName:desc">Name Z to A</option>
              <option value="createdAt:desc">Recently added</option>
              <option value="authorityStatus:asc">Authority status</option>
            </select>
          </div>
          <button type="submit" className="rounded-md border border-ink-600 bg-ink-800 px-4 py-2 text-sm font-medium text-mist-100 hover:bg-ink-700">Search</button>
        </form>
      </Panel>

      <Panel>
        <PanelHeader title="Carriers" description={`${pagination.total} record${pagination.total === 1 ? "" : "s"}`} />
        {loading ? <LoadingState label="Loading carrier directory..." /> : null}
        {!loading && visibleError ? <ErrorState title="Carrier directory unavailable" description={visibleError.message} code={visibleError.code} action={<button type="button" onClick={() => setRetryKey((current) => current + 1)} className="rounded-md border border-ink-600 px-3 py-2 text-xs text-mist-200">Retry</button>} /> : null}
        {!loading && !visibleError && carriers.length === 0 ? (
          <EmptyState
            title={filters.query || filters.authorityStatus || filters.overallStatus ? "No matching carriers" : "No carriers yet"}
            description={filters.query || filters.authorityStatus || filters.overallStatus ? "Adjust the search or filters and try again." : "Add a carrier to start building this company's directory."}
            action={canCreate && !demoMode ? <Link href="/dashboard/carriers/new" className="rounded-md bg-brand-500 px-3 py-2 text-xs font-semibold text-ink-950">Add carrier</Link> : null}
          />
        ) : null}
        {!loading && !visibleError && carriers.length > 0 ? (
          <>
            <div className="hidden md:block">
              <DataTable caption="Carrier directory results" headers={HEADERS}>
                {carriers.map((carrier) => (
                  <tr key={carrier._id} className="hover:bg-ink-800/40">
                    <td className="px-4 py-3"><Link href={`/dashboard/carriers/${carrier._id}`} className="text-sm font-medium text-brand-300 hover:underline">{carrier.legalName}</Link>{carrier.dbaName ? <div className="mt-0.5 text-xs text-mist-500">DBA {carrier.dbaName}</div> : null}</td>
                    <td className="px-4 py-3 font-mono text-xs text-mist-300">{carrier.dotNumber}<div className="mt-0.5 text-mist-500">{carrier.mcNumber}</div></td>
                    <td className="px-4 py-3 text-xs text-mist-300">{carrier.authorityStatus}</td>
                    <td className="px-4 py-3 text-xs text-mist-300">{carrier.safetyRating}</td>
                    <td className="px-4 py-3"><StatusBadge status={carrier.overallStatus} size="sm" /></td>
                  </tr>
                ))}
              </DataTable>
            </div>
            <ul className="divide-y divide-ink-800 md:hidden">
              {carriers.map((carrier) => (
                <li key={carrier._id} className="px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0"><Link href={`/dashboard/carriers/${carrier._id}`} className="break-words text-sm font-semibold text-brand-300">{carrier.legalName}</Link>{carrier.dbaName ? <p className="mt-0.5 text-xs text-mist-500">DBA {carrier.dbaName}</p> : null}</div>
                    <StatusBadge status={carrier.overallStatus} size="sm" />
                  </div>
                  <p className="mt-2 font-mono text-xs text-mist-400">DOT {carrier.dotNumber} · MC {carrier.mcNumber}</p>
                  <p className="mt-1 text-xs text-mist-500">{carrier.authorityStatus} authority · {carrier.safetyRating}</p>
                </li>
              ))}
            </ul>
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-700 px-4 py-3">
              <p className="text-xs text-mist-500">Page {pagination.page} of {Math.max(pagination.totalPages, 1)}</p>
              <div className="flex gap-2">
                <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((current) => Math.max(1, current - 1))} className="rounded-md border border-ink-700 px-3 py-1.5 text-xs text-mist-300 disabled:opacity-40">Previous</button>
                <button type="button" disabled={page >= pagination.totalPages || loading} onClick={() => setPage((current) => current + 1)} className="rounded-md border border-ink-700 px-3 py-1.5 text-xs text-mist-300 disabled:opacity-40">Next</button>
              </div>
            </footer>
          </>
        ) : null}
      </Panel>
    </div>
  );
}
