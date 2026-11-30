"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Panel, PanelHeader, StatusBadge, DataPoint } from "@/components/ui";
import { formatCurrency, formatDate, formatLoadStatus } from "@/lib/format";

const NEXT_STATUS_BY_CURRENT = {
  ASSIGNED: ["DISPATCHED", "EXCEPTION"],
  DISPATCHED: ["PICKED_UP", "IN_TRANSIT", "EXCEPTION"],
  PICKED_UP: ["IN_TRANSIT", "DELIVERED", "EXCEPTION"],
  IN_TRANSIT: ["DELIVERED", "EXCEPTION"],
};

export function LoadWorkflowPanel({ load, onLoadChange }) {
  const [eligible, setEligible] = useState([]);
  const [tenders, setTenders] = useState([]);
  const [profitability, setProfitability] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [tenderRate, setTenderRate] = useState(String(load.carrierCost || ""));
  const [podForm, setPodForm] = useState({ signedBy: "", documentUri: "", conditionAtDelivery: "GOOD", notes: "" });
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  const loadId = load?._id;

  const fetchWorkflowState = useCallback(async () => {
    if (!loadId) return null;
    const [eligRes, tendRes, profRes, tlRes] = await Promise.all([
      fetch(`/api/workflow/loads/${encodeURIComponent(loadId)}/eligible-carriers`, { cache: "no-store" }),
      fetch(`/api/tenders?loadId=${encodeURIComponent(loadId)}`, { cache: "no-store" }),
      fetch(`/api/workflow/loads/${encodeURIComponent(loadId)}/profitability`, { cache: "no-store" }),
      fetch(`/api/workflow/loads/${encodeURIComponent(loadId)}/timeline`, { cache: "no-store" }),
    ]);
    return {
      carriers: eligRes.ok ? (await eligRes.json()).carriers || [] : null,
      tenders: tendRes.ok ? (await tendRes.json()).tenders || [] : null,
      profitability: profRes.ok ? (await profRes.json()).profitability || null : undefined,
      timeline: tlRes.ok ? (await tlRes.json()).timeline || [] : null,
    };
  }, [loadId]);

  const applyWorkflowState = useCallback((state) => {
    if (!state) return;
    if (state.carriers !== null) setEligible(state.carriers);
    if (state.tenders !== null) setTenders(state.tenders);
    if (state.profitability !== undefined) setProfitability(state.profitability);
    if (state.timeline !== null) setTimeline(state.timeline);
  }, []);

  const refresh = useCallback(async () => {
    try {
      applyWorkflowState(await fetchWorkflowState());
    } catch {
      // Non-fatal: supplemental panels remain empty until explicit refresh
    }
  }, [fetchWorkflowState, applyWorkflowState]);

  useEffect(() => {
    let active = true;
    fetchWorkflowState()
      .then((state) => { if (active) applyWorkflowState(state); })
      .catch(() => {});
    return () => { active = false; };
  }, [fetchWorkflowState, applyWorkflowState]);

  async function postJson(url, method, body) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body || {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Workflow action failed.");
      if (data.load && onLoadChange) onLoadChange(data.load);
      await refresh();
      return data;
    } catch (err) {
      setError(err?.message || "Workflow action failed.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function handleTender(carrierId) {
    const rate = Number(tenderRate);
    if (!Number.isFinite(rate) || rate <= 0) {
      setError("Enter a positive tender rate before sending.");
      return;
    }
    const res = await postJson(`/api/workflow/loads/${encodeURIComponent(load._id)}/tender`, "POST", {
      carrierId,
      offeredRate: rate,
      idempotencyKey: `web-tender-${load._id}-${carrierId}-${rate}`,
    });
    if (res) setNotice("Tender sent to carrier.");
  }

  async function handleStatusStep(status) {
    const res = await postJson(`/api/workflow/loads/${encodeURIComponent(load._id)}/status`, "PATCH", {
      status,
      notes: `Transitioned to ${status}`,
    });
    if (res) setNotice(`Load updated to ${formatLoadStatus(status)}.`);
  }

  async function handlePodSubmit(e) {
    e.preventDefault();
    if (!podForm.signedBy.trim()) {
      setError("Receiver signature name is required for POD.");
      return;
    }
    const res = await postJson(`/api/workflow/loads/${encodeURIComponent(load._id)}/pod`, "POST", podForm);
    if (res) setNotice("Proof of delivery recorded and financials auto-generated.");
  }

  async function handleReconcile() {
    const res = await postJson(`/api/workflow/loads/${encodeURIComponent(load._id)}/reconcile`, "POST", {
      notes: "Reconciled via dispatch web workspace",
    });
    if (res) setNotice("Load reconciled.");
  }

  async function handleCancelConfirm() {
    const res = await postJson(`/api/workflow/loads/${encodeURIComponent(load._id)}/cancel`, "POST", {
      reason: cancelReason.trim() || "Cancelled by broker",
    });
    if (res) {
      setConfirmCancel(false);
      setNotice("Load cancelled.");
    }
  }

  const nextStatuses = NEXT_STATUS_BY_CURRENT[load.status] || [];

  return (
    <div className="space-y-6">
      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <Panel>
        <PanelHeader
          title="Lifecycle controls & margin"
          description="Advance operational milestones, record POD, reconcile settlement, or cancel."
          action={
            <div className="flex flex-wrap gap-2">
              {nextStatuses.map((st) => (
                <Button key={st} size="sm" disabled={busy} onClick={() => handleStatusStep(st)}>
                  Mark {formatLoadStatus(st)}
                </Button>
              ))}
              {["INVOICED", "PAID"].includes(load.status) ? (
                <Button size="sm" disabled={busy} onClick={handleReconcile}>Reconcile load</Button>
              ) : null}
              {!["DELIVERED", "POD_RECEIVED", "INVOICED", "PAID", "RECONCILED", "CANCELLED"].includes(load.status) ? (
                <Button size="sm" variant="danger" disabled={busy} onClick={() => setConfirmCancel(true)}>Cancel load</Button>
              ) : null}
            </div>
          }
        />
        {profitability ? (
          <div className="grid grid-cols-2 gap-4 px-5 py-4 sm:grid-cols-4">
            <DataPoint label="Customer rate" value={formatCurrency(profitability.revenue)} mono />
            <DataPoint label="Carrier cost" value={formatCurrency(profitability.carrierCost)} mono />
            <DataPoint label="Gross margin" value={formatCurrency(profitability.grossMargin)} mono />
            <DataPoint label="Margin %" value={`${profitability.marginPercent ?? 0}%`} mono />
          </div>
        ) : null}
      </Panel>

      {["DELIVERED", "IN_TRANSIT", "PICKED_UP"].includes(load.status) ? (
        <Panel>
          <PanelHeader title="Record proof of delivery (POD)" description="Submitting POD automatically generates the customer invoice and carrier payable." />
          <form onSubmit={handlePodSubmit} className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-4">
            <input
              required
              placeholder="Signed by (receiver name)"
              value={podForm.signedBy}
              onChange={(e) => setPodForm((f) => ({ ...f, signedBy: e.target.value }))}
              className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100"
            />
            <input
              placeholder="Document URI / reference"
              value={podForm.documentUri}
              onChange={(e) => setPodForm((f) => ({ ...f, documentUri: e.target.value }))}
              className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100"
            />
            <select
              value={podForm.conditionAtDelivery}
              onChange={(e) => setPodForm((f) => ({ ...f, conditionAtDelivery: e.target.value }))}
              className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100"
            >
              <option value="GOOD">Good</option>
              <option value="DAMAGED">Damaged</option>
              <option value="SHORT">Short</option>
              <option value="OVER">Over</option>
            </select>
            <Button type="submit" size="sm" disabled={busy}>Submit POD</Button>
          </form>
        </Panel>
      ) : null}

      {["POSTED", "TENDERED"].includes(load.status) ? (
        <Panel>
          <PanelHeader
            title="Eligible carriers & tendering"
            description="Ranked by load-specific vetting readiness. Specify offered carrier rate to send a tender."
            action={
              <input
                type="number"
                min="1"
                placeholder="Offered rate ($)"
                value={tenderRate}
                onChange={(e) => setTenderRate(e.target.value)}
                className="w-36 rounded-lg border border-ink-600 bg-ink-850 px-3 py-1.5 text-xs text-mist-100"
              />
            }
          />
          {eligible.length === 0 ? (
            <p className="px-5 py-4 text-xs text-mist-500">No active company carriers found for matching.</p>
          ) : (
            <ul className="divide-y divide-ink-800 text-xs">
              {eligible.slice(0, 8).map((entry) => (
                <li key={entry.carrier.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <p className="font-medium text-mist-100">{entry.carrier.legalName}</p>
                    <p className="text-[11px] text-mist-500">DOT {entry.carrier.dotNumber} · Passed {entry.evaluation.passedChecks} · Failed {entry.evaluation.failedChecks}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={entry.evaluation.overallStatus} size="sm" />
                    <Button size="sm" variant="secondary" disabled={busy} onClick={() => handleTender(entry.carrier.id)}>
                      Send tender
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      ) : null}

      {tenders.length > 0 ? (
        <Panel>
          <PanelHeader title="Active & historical tenders" description="Carrier offers, counter-offers, and tender status history." />
          <ul className="divide-y divide-ink-800 text-xs">
            {tenders.map((t) => (
              <li key={t._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div>
                  <span className="font-mono text-mist-100">{t.tenderNumber}</span> · {t.carrierName || t.carrier?.legalName} ·{" "}
                  <span className="text-mist-300">Offered {formatCurrency(t.offeredRate)}</span>
                  {t.counterRate ? <span className="text-review-400"> · Counter {formatCurrency(t.counterRate)}</span> : null}
                  {" "}({t.status})
                </div>
                <div className="flex gap-2">
                  {t.status === "COUNTERED" ? (
                    <Button size="sm" disabled={busy} onClick={() => postJson(`/api/tenders/${encodeURIComponent(t._id)}/accept-counter`, "POST")}>
                      Accept counter
                    </Button>
                  ) : null}
                  {["SENT", "VIEWED", "COUNTERED"].includes(t.status) ? (
                    <Button size="sm" variant="danger" disabled={busy} onClick={() => postJson(`/api/tenders/${encodeURIComponent(t._id)}/withdraw`, "POST")}>
                      Withdraw
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {timeline.length > 0 ? (
        <Panel>
          <PanelHeader title="Operational event timeline" description="Complete chronological history of load milestones." />
          <ul className="divide-y divide-ink-800 text-xs">
            {timeline.map((evt, i) => (
              <li key={evt.id || i} className="flex items-center justify-between px-5 py-2.5">
                <span className="text-mist-200">{evt.summary}</span>
                <span className="text-mist-500">{formatDate(evt.occurredAt, { withTime: true })}</span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {confirmCancel ? (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-lg border border-ink-600 bg-ink-900 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-mist-50">Cancel load {load.loadNumber}?</h2>
            <p className="text-xs text-mist-400">Cancelling withdraws open tenders and prevents dispatch transitions.</p>
            <textarea
              rows={2}
              placeholder="Cancellation reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full rounded-lg border border-ink-600 bg-ink-950 p-2 text-xs text-mist-100"
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setConfirmCancel(false)}>Keep load</Button>
              <Button size="sm" variant="danger" disabled={busy} onClick={handleCancelConfirm}>Confirm cancel</Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
