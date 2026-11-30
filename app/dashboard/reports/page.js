"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Panel, PanelHeader } from "@/components/ui";
import { EmptyState, LoadingState } from "@/components/states";
import { MetricCard } from "@/components/dashboard-metric";
import { getLoadReport, getTmsDashboard, listExpiringDocuments, listInvoices, listPayables } from "@/lib/data";
import { formatCurrency, formatDate } from "@/lib/format";

export default function ReportsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dashboard, setDashboard] = useState(null);
  const [report, setReport] = useState({ loads: [], totals: {} });
  const [expiringDocs, setExpiringDocs] = useState([]);
  const [arTotal, setArTotal] = useState(0);
  const [apTotal, setApTotal] = useState(0);

  const [filters, setFilters] = useState({ status: "", fromDate: "", toDate: "" });

  const fetchReportPayload = useCallback(async (activeFilters) => {
    const [dash, loadRep, expRes, invRes, payRes] = await Promise.all([
      getTmsDashboard().catch(() => null),
      getLoadReport(activeFilters),
      listExpiringDocuments({ days: 30 }).catch(() => ({ items: [] })),
      listInvoices({ limit: 100 }).catch(() => ({ invoices: [] })),
      listPayables({ limit: 100 }).catch(() => ({ payables: [] })),
    ]);
    return { dash, loadRep, expRes, invRes, payRes };
  }, []);

  const applyReportPayload = useCallback(({ dash, loadRep, expRes, invRes, payRes }) => {
    setDashboard(dash);
    setReport(loadRep || { loads: [], totals: {} });
    setExpiringDocs(expRes.items || expRes.documents || []);
    setArTotal((invRes.invoices || []).filter((i) => i.status !== "void").reduce((s, i) => s + Number(i.amount || 0), 0));
    setApTotal((payRes.payables || []).filter((p) => p.status !== "void").reduce((s, p) => s + Number(p.amount || 0), 0));
  }, []);

  const fetchReports = useCallback(async (activeFilters) => {
    setLoading(true);
    setError("");
    try {
      applyReportPayload(await fetchReportPayload(activeFilters));
    } catch (err) {
      setError(err?.message || "Could not load reports.");
    } finally {
      setLoading(false);
    }
  }, [fetchReportPayload, applyReportPayload]);

  useEffect(() => {
    let active = true;
    fetchReportPayload({ status: "", fromDate: "", toDate: "" })
      .then((payload) => { if (active) applyReportPayload(payload); })
      .catch((err) => { if (active) setError(err?.message || "Could not load reports."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchReportPayload, applyReportPayload]);

  function exportReportCsv() {
    const headers = ["LoadNumber", "Shipper", "Status", "Equipment", "CustomerRate", "CarrierCost", "Margin"];
    const rows = (report.loads || []).map((l) => [
      l.loadNumber,
      `"${String(l.shipperName || "").replace(/"/g, '""')}"`,
      l.status,
      l.equipmentType,
      l.customerRate || 0,
      l.carrierCost || 0,
      Number(l.customerRate || 0) - Number(l.carrierCost || 0),
    ].join(","));
    const blob = new Blob([[headers.join(","), ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `freight-load-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <PanelHeader
        title="Operational & financial reports"
        description="Live lane profitability, load margin breakdown, AR/AP volume, and compliance expiry risk."
        action={<Button size="sm" variant="secondary" onClick={exportReportCsv}>Export load CSV</Button>}
      />

      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Report load count" value={report.loads?.length ?? 0} accent="brand" />
        <MetricCard label="Gross freight revenue" value={formatCurrency(dashboard?.financials?.totalCustomerRevenue ?? arTotal)} accent="pass" />
        <MetricCard label="Carrier cost / AP" value={formatCurrency(dashboard?.financials?.totalCarrierCost ?? apTotal)} />
        <MetricCard label="Expiring docs (30d)" value={expiringDocs.length} accent={expiringDocs.length > 0 ? "warn" : "pass"} />
      </div>

      <Panel>
        <form
          onSubmit={(e) => { e.preventDefault(); fetchReports(filters); }}
          className="flex flex-wrap items-end gap-3 border-b border-ink-700 px-5 py-4"
        >
          <label className="text-xs text-mist-300">
            <span className="mb-1 block text-[10px] uppercase text-mist-500">Status</span>
            <select value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))} className="rounded-lg border border-ink-700 bg-ink-950 px-3 py-1.5 text-xs text-mist-100">
              <option value="">All</option>
              {["POSTED", "TENDERED", "ASSIGNED", "DISPATCHED", "PICKED_UP", "IN_TRANSIT", "DELIVERED", "POD_RECEIVED", "INVOICED", "RECONCILED", "CANCELLED"].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="text-xs text-mist-300">
            <span className="mb-1 block text-[10px] uppercase text-mist-500">From</span>
            <input type="date" value={filters.fromDate} onChange={(e) => setFilters((f) => ({ ...f, fromDate: e.target.value }))} className="rounded-lg border border-ink-700 bg-ink-950 px-3 py-1.5 text-xs text-mist-100" />
          </label>
          <label className="text-xs text-mist-300">
            <span className="mb-1 block text-[10px] uppercase text-mist-500">To</span>
            <input type="date" value={filters.toDate} onChange={(e) => setFilters((f) => ({ ...f, toDate: e.target.value }))} className="rounded-lg border border-ink-700 bg-ink-950 px-3 py-1.5 text-xs text-mist-100" />
          </label>
          <Button type="submit" size="sm">Apply filters</Button>
        </form>

        {loading ? (
          <LoadingState label="Generating report…" />
        ) : (report.loads || []).length === 0 ? (
          <EmptyState title="No loads match this report" description="Adjust date or status criteria to broaden results." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-ink-700 bg-ink-850 text-left text-[10px] uppercase text-mist-500">
                  <th className="px-4 py-2.5">Load #</th>
                  <th className="px-4 py-2.5">Shipper</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Customer rate</th>
                  <th className="px-4 py-2.5 text-right">Carrier cost</th>
                  <th className="px-4 py-2.5 text-right">Margin</th>
                  <th className="px-4 py-2.5">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800">
                {report.loads.map((load) => {
                  const margin = Number(load.customerRate || 0) - Number(load.carrierCost || 0);
                  return (
                    <tr key={load._id} className="hover:bg-ink-800/30">
                      <td className="px-4 py-2.5 font-mono text-brand-300">{load.loadNumber}</td>
                      <td className="px-4 py-2.5 text-mist-200">{load.shipperName}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-mist-300">{load.status}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatCurrency(load.customerRate)}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatCurrency(load.carrierCost)}</td>
                      <td className={`px-4 py-2.5 text-right font-mono ${margin >= 0 ? "text-pass-400" : "text-fail-400"}`}>{formatCurrency(margin)}</td>
                      <td className="px-4 py-2.5 text-mist-400">{formatDate(load.createdAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
