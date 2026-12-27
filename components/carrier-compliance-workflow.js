"use client";

import { useCallback, useState } from "react";
import { Alert, Button, Panel, PanelHeader, StatusBadge } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { bffFetch } from "@/lib/csrf-client";

export function CarrierComplianceWorkflow({ carrierId, isDemoData = false, permissions, onCarrierUpdate }) {
  const [history, setHistory] = useState([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [decisionAction, setDecisionAction] = useState(null); // "approve" | "reject" | "suspend" | "reactivate"
  const [reason, setReason] = useState("");
  const [reviewerNotes, setReviewerNotes] = useState("");

  const loadHistory = useCallback(async () => {
    if (!permissions?.history || !carrierId || isDemoData || typeof fetch !== "function") return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/carriers/${encodeURIComponent(carrierId)}/qualification-history`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load history.");
      setHistory(data.history || []);
      setHistoryLoaded(true);
    } catch (err) {
      setError(err.message || "Could not load history.");
    } finally {
      setBusy(false);
    }
  }, [carrierId, isDemoData, permissions?.history]);

  async function handleQualify() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await bffFetch(`/api/carriers/${encodeURIComponent(carrierId)}/qualify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Qualification check failed.");
      setNotice(`Full vetting completed: ${data.evaluation?.overallStatus || "recorded"}`);
      await loadHistory();
    } catch (err) {
      setError(err?.message || "Qualification failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDecisionSubmit(e) {
    e.preventDefault();
    if (!decisionAction) return;
    if (!reason.trim()) {
      setError("A written reason is required for compliance audit records.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await bffFetch(`/api/carriers/${encodeURIComponent(carrierId)}/${decisionAction}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim(), reviewerNotes: reviewerNotes.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Could not ${decisionAction} carrier.`);
      if (data.carrier && onCarrierUpdate) onCarrierUpdate(data.carrier);
      setNotice(`Carrier status updated via ${decisionAction}.`);
      setDecisionAction(null);
      setReason("");
      setReviewerNotes("");
      await loadHistory();
    } catch (err) {
      setError(err?.message || "Compliance decision failed.");
    } finally {
      setBusy(false);
    }
  }

  if (isDemoData || !permissions || !Object.values(permissions).some(Boolean)) {
    return null;
  }

  return (
    <Panel>
      <PanelHeader
        title="Qualification & compliance governance"
        description="Review qualification records and track compliance decisions."
        action={
          <div className="flex flex-wrap gap-2">
            {permissions.qualify && <Button size="sm" variant="secondary" disabled={busy} onClick={handleQualify}>
              {busy ? "Running…" : "Run qualification"}
            </Button>}
            {permissions.decide && <>
            <Button size="sm" disabled={busy} onClick={() => setDecisionAction("approve")}>Approve</Button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => setDecisionAction("reactivate")}>Reactivate</Button>
            <Button size="sm" variant="danger" disabled={busy} onClick={() => setDecisionAction("suspend")}>Suspend</Button>
            <Button size="sm" variant="danger" disabled={busy} onClick={() => setDecisionAction("reject")}>Reject</Button></>}
          </div>
        }
      />

      {error ? <div className="px-5 pt-3"><Alert tone="error">{error}</Alert></div> : null}
      {notice ? <div className="px-5 pt-3"><Alert tone="success">{notice}</Alert></div> : null}

      {permissions.history && <div className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[11px] font-medium uppercase tracking-wider text-mist-500">Qualification history</h3>
          <Button size="sm" variant="secondary" disabled={busy} onClick={loadHistory}>
            {historyLoaded ? "Refresh history" : "Load history"}
          </Button>
        </div>
        {history.length === 0 ? (
          <p className="text-xs text-mist-500">
            {historyLoaded ? "No versioned qualification records recorded yet." : "Click Load history to inspect versioned qualification audits."}
          </p>
        ) : (
          <ul className="divide-y divide-ink-800 text-xs">
            {history.map((entry) => (
              <li key={entry._id || entry.version} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <div>
                  <span className="font-mono text-mist-200">v{entry.version}</span> ·{" "}
                  <span className="font-medium text-mist-100">{entry.status}</span> — {entry.reason || "Evaluated"}
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={entry.overallStatus} size="sm" />
                  <span className="text-mist-500">{formatDate(entry.evaluatedAt || entry.createdAt)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>}

      {decisionAction ? (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form onSubmit={handleDecisionSubmit} className="w-full max-w-md rounded-lg border border-ink-600 bg-ink-900 p-5 space-y-4">
            <h2 className="text-sm font-semibold capitalize text-mist-50">{decisionAction} carrier</h2>
            <label className="block text-xs text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Decision reason (required)</span>
              <input
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Verified ACORD 25 certificate and active FMCSA docket"
                className="w-full rounded-lg border border-ink-600 bg-ink-950 px-3 py-2 text-xs text-mist-100"
              />
            </label>
            <label className="block text-xs text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Reviewer notes</span>
              <textarea
                rows={2}
                value={reviewerNotes}
                onChange={(e) => setReviewerNotes(e.target.value)}
                className="w-full rounded-lg border border-ink-600 bg-ink-950 px-3 py-2 text-xs text-mist-100"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="secondary" onClick={() => setDecisionAction(null)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={busy}>Confirm {decisionAction}</Button>
            </div>
          </form>
        </div>
      ) : null}
    </Panel>
  );
}
