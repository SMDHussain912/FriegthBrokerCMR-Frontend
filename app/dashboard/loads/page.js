/**
 * Loads list — every load in the brokerage with vetting status.
 *
 * Fetches at request time (no caching). Clicking a load opens its detail
 * page with load-specific eligibility evaluation and the evidence drawer.
 */

import Link from "next/link";
import { Panel, PanelHeader, LoadStatusBadge, Chip, DataTable, Button } from "@/components/ui";
import { EmptyState, TableSkeleton } from "@/components/states";
import { LoadTemplatesPanel } from "@/components/load-templates-panel";
import { listLoadsServer } from "@/lib/data.server";
import { formatCurrency, formatEquipment, formatRoute } from "@/lib/format";
import { Suspense } from "react";

const PAGE_SIZE = 25;

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "POSTED", label: "Posted" },
  { value: "TENDERED", label: "Tendered" },
  { value: "ASSIGNED", label: "Assigned" },
  { value: "DISPATCHED", label: "Dispatched" },
  { value: "PICKED_UP", label: "Picked up" },
  { value: "IN_TRANSIT", label: "In transit" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "POD_RECEIVED", label: "POD received" },
  { value: "INVOICED", label: "Invoiced" },
  { value: "PAID", label: "Paid" },
  { value: "RECONCILED", label: "Reconciled" },
  { value: "EXCEPTION", label: "Exception" },
  { value: "CANCELLED", label: "Cancelled" },
];

function buildHref({ page, status }) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/dashboard/loads${query ? `?${query}` : ""}`;
}

const HEADERS = [
  { label: "Load #" },
  { label: "Route" },
  { label: "Shipper" },
  { label: "Equipment" },
  { label: "Status" },
  { label: "Assigned carrier" },
  { label: "Value", align: "right" },
];

export default async function LoadsPage({ searchParams }) {
  const { page: pageParam, status: statusParam } = await searchParams;
  const page = Math.max(Number(pageParam) || 1, 1);
  const status = typeof statusParam === "string" ? statusParam.toUpperCase() : "";

  let loads = [];
  let pagination = null;
  let loadsError = null;

  try {
    const result = await listLoadsServer({ page, limit: PAGE_SIZE, status: status || undefined });
    loads = result.loads;
    pagination = result.pagination;
  } catch (error) {
    loadsError = error instanceof Error ? error.message : "Failed to load loads";
    loads = [];
  }

  if (loadsError && loads.length === 0) {
    return (
      <Panel>
        <PanelHeader
          title="Loads"
          description="Active company context required to view loads."
          action={
            <Link href="/dashboard/companies" className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-500">
              Select company
            </Link>
          }
        />
        <div className="p-4 text-sm text-amber-300">{loadsError}</div>
      </Panel>
    );
  }

  if (loads.length === 0) {
    return (
      <div className="space-y-6">
        <Panel>
          <PanelHeader
            title="Loads"
            description="No loads in the brokerage."
            action={
              <Link href="/dashboard/loads/create" className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-500">
                Create load
              </Link>
            }
          />
          <EmptyState
            title="No loads yet"
            description="Create a load to begin carrier vetting and dispatch."
          />
        </Panel>
        <LoadTemplatesPanel />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PanelHeader
        title="Loads"
        description={
          pagination
            ? `${pagination.total} load${pagination.total === 1 ? "" : "s"} · page ${pagination.page} of ${pagination.totalPages}`
            : `${loads.length} load${loads.length === 1 ? "" : "s"} in the brokerage`
        }
      />

      <form action="/dashboard/loads" method="get" className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-mist-400">
          <span className="mb-1 block text-[10px] uppercase tracking-wide">Status</span>
          <select
            name="status"
            defaultValue={status}
            className="rounded-md border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-100"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" size="sm" variant="secondary">
          Filter
        </Button>
      </form>
      <Suspense fallback={<TableSkeleton rows={5} columns={7} />}>
        <DataTable
          caption="Loads in the brokerage, with status, assigned carrier and declared cargo value."
          headers={HEADERS}
        >
          {loads.map((load) => (
            <tr
              key={load._id}
              className="hover:bg-ink-800/50 transition-colors"
            >
              <td className="px-4 py-3">
                <Link
                  href={`/dashboard/loads/${load._id}`}
                  className="font-mono text-xs text-brand-300 hover:underline"
                >
                  {load.loadNumber}
                </Link>
              </td>
              <td className="px-4 py-3 text-xs text-mist-200">
                {formatRoute(load.origin, load.destination)}
              </td>
              <td className="px-4 py-3 text-xs text-mist-300">
                {load.shipperName}
              </td>
              <td className="px-4 py-3 text-xs text-mist-300">
                <Chip tone="neutral">{formatEquipment(load.equipmentType)}</Chip>
              </td>
              <td className="px-4 py-3 text-xs">
                <LoadStatusBadge status={load.status} size="sm" />
              </td>
              <td className="px-4 py-3 text-xs text-mist-300">
                {load.assignedCarrier?.legalName || "—"}
              </td>
              <td className="px-4 py-3 text-right text-xs font-mono tabular-nums text-mist-200">
                {formatCurrency(load.declaredCargoValue)}
              </td>
            </tr>
          ))}
        </DataTable>
      </Suspense>

      {pagination && pagination.totalPages > 1 ? (
        <nav aria-label="Load pagination" className="flex items-center justify-between">
          {pagination.page > 1 ? (
            <Link
              href={buildHref({ page: pagination.page - 1, status })}
              className="rounded-md border border-ink-700 px-3 py-1.5 text-xs text-mist-200 hover:bg-ink-850"
            >
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-[11px] text-mist-500">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          {pagination.page < pagination.totalPages ? (
            <Link
              href={buildHref({ page: pagination.page + 1, status })}
              className="rounded-md border border-ink-700 px-3 py-1.5 text-xs text-mist-200 hover:bg-ink-850"
            >
              Next
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}

      <LoadTemplatesPanel />
    </div>
  );
}
