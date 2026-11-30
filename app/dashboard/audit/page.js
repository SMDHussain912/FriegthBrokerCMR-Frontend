"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Panel, PanelHeader } from "@/components/ui";
import { EmptyState, LoadingState } from "@/components/states";
import { listCompanyAuditEvents } from "@/lib/data";
import { formatDate } from "@/lib/format";

export default function AuditLogPage() {
  const [companyId, setCompanyId] = useState("");
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [severityFilter, setSeverityFilter] = useState("");
  const [page, setPage] = useState(1);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const ctxRes = await fetch("/api/companies/active", { cache: "no-store" });
      const ctx = await ctxRes.json().catch(() => ({}));
      if (!ctx?.companyId) {
        setCompanyId("");
        setEvents([]);
        return;
      }
      setCompanyId(ctx.companyId);
      const data = await listCompanyAuditEvents(ctx.companyId, {
        limit: 50,
        page,
        action: actionFilter || undefined,
        severity: severityFilter || undefined,
      });
      setEvents(data.events || data.auditEvents || []);
    } catch (err) {
      setError(err?.message || "Could not load audit trail.");
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter, severityFilter]);

  useEffect(() => {
    let active = true;
    fetch("/api/companies/active", { cache: "no-store" })
      .then((r) => r.json().catch(() => ({})))
      .then(async (ctx) => {
        if (!active) return;
        if (!ctx?.companyId) {
          setCompanyId("");
          setEvents([]);
          setLoading(false);
          return;
        }
        setCompanyId(ctx.companyId);
        const data = await listCompanyAuditEvents(ctx.companyId, {
          limit: 50,
          page,
          action: actionFilter || undefined,
          severity: severityFilter || undefined,
        });
        if (!active) return;
        setEvents(data.events || data.auditEvents || []);
        setError("");
      })
      .catch((err) => {
        if (active) setError(err?.message || "Could not load audit trail.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [page, actionFilter, severityFilter]);

  function exportCsv() {
    const rows = events.map((e) => [
      e.occurredAt || e.createdAt,
      e.action,
      e.entityType,
      e.severity,
      `"${String(e.summary || "").replace(/"/g, '""')}"`,
    ].join(","));
    const csv = ["Timestamp,Action,EntityType,Severity,Summary", ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <PanelHeader
        title="Immutable audit history"
        description="Append-only security, compliance, operational, and financial audit events scoped to the active company."
        action={<Button size="sm" variant="secondary" disabled={events.length === 0} onClick={exportCsv}>Export CSV</Button>}
      />

      {error ? <Alert tone="error">{error}</Alert> : null}

      <Panel>
        <div className="flex flex-wrap items-center gap-3 border-b border-ink-700 px-5 py-3">
          <input
            type="search"
            placeholder="Filter by action code…"
            value={actionFilter}
            onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}
            className="rounded-lg border border-ink-700 bg-ink-950 px-3 py-1.5 text-xs text-mist-100"
          />
          <select
            aria-label="Severity filter"
            value={severityFilter}
            onChange={(e) => { setSeverityFilter(e.target.value); setPage(1); }}
            className="rounded-lg border border-ink-700 bg-ink-950 px-3 py-1.5 text-xs text-mist-100"
          >
            <option value="">All severities</option>
            <option value="info">Info</option>
            <option value="warning">Warning</option>
            <option value="error">Error</option>
            <option value="critical">Critical</option>
          </select>
          <Button size="sm" variant="secondary" onClick={loadAudit}>Refresh</Button>
        </div>

        {!companyId && !loading ? (
          <EmptyState title="Select a company first" description="Audit history requires an active production company context." />
        ) : loading ? (
          <LoadingState label="Loading immutable audit events…" />
        ) : events.length === 0 ? (
          <EmptyState title="No audit events found" description="No recorded events match your filter." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-ink-700 bg-ink-850 text-left text-[10px] uppercase text-mist-500">
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Entity</th>
                  <th className="px-4 py-2.5">Severity</th>
                  <th className="px-4 py-2.5">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800">
                {events.map((evt) => (
                  <tr key={evt._id} className="hover:bg-ink-800/30">
                    <td className="px-4 py-2.5 text-mist-400">{formatDate(evt.occurredAt || evt.createdAt, { withTime: true })}</td>
                    <td className="px-4 py-2.5 font-mono text-mist-100">{evt.action}</td>
                    <td className="px-4 py-2.5 text-mist-300">{evt.entityType}</td>
                    <td className="px-4 py-2.5 uppercase text-[10px] text-mist-300">{evt.severity || "info"}</td>
                    <td className="px-4 py-2.5 text-mist-200">{evt.summary}</td>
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
