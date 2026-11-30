"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Panel, PanelHeader } from "@/components/ui";
import { formatCurrency } from "@/lib/format";

export function FinanceAnalyticsPanel() {
  const [aging, setAging] = useState(null);
  const [profitability, setProfitability] = useState(null);
  const [loads, setLoads] = useState([]);
  const [chargeForm, setChargeForm] = useState({ loadId: "", chargeType: "DETENTION", amount: "150", billableToCustomer: true, payableToCarrier: false });
  const [periodForm, setPeriodForm] = useState(() => ({
    startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
  }));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const fetchAnalytics = useCallback(async () => {
    const [agingRes, profRes, loadRes] = await Promise.all([
      fetch("/api/finance/aging", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/finance/profitability", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/loads?limit=50", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    return {
      aging: agingRes?.aging || null,
      profitability: profRes?.profitability || null,
      loads: loadRes?.loads || [],
    };
  }, []);

  const refresh = useCallback(async () => {
    const data = await fetchAnalytics();
    setAging(data.aging);
    setProfitability(data.profitability);
    setLoads(data.loads);
  }, [fetchAnalytics]);

  useEffect(() => {
    let active = true;
    fetchAnalytics().then((data) => {
      if (!active) return;
      setAging(data.aging);
      setProfitability(data.profitability);
      setLoads(data.loads);
    });
    return () => { active = false; };
  }, [fetchAnalytics]);

  async function handleAddCharge(e) {
    e.preventDefault();
    if (!chargeForm.loadId) {
      setError("Select a load first.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/finance/loads/${encodeURIComponent(chargeForm.loadId)}/charges`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chargeType: chargeForm.chargeType,
          amount: Number(chargeForm.amount),
          billableToCustomer: chargeForm.billableToCustomer,
          payableToCarrier: chargeForm.payableToCarrier,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not add accessorial charge.");
      setNotice(`Added ${chargeForm.chargeType} charge cleanly.`);
      await refresh();
    } catch (err) {
      setError(err?.message || "Failed to add charge.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePeriodClose(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/finance/period-close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...periodForm, currency: "USD" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Period close failed.");
      setNotice(`Period closed & reconciled (${periodForm.startDate} to ${periodForm.endDate}).`);
    } catch (err) {
      setError(err?.message || "Period close failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Accessorial, detention & fuel charges" description="Record billable or payable load charges and recalculate margins immediately." />
          <form onSubmit={handleAddCharge} className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2 text-xs">
            <select required value={chargeForm.loadId} onChange={(e) => setChargeForm((f) => ({ ...f, loadId: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100 sm:col-span-2">
              <option value="">Select load…</option>
              {loads.map((l) => (
                <option key={l._id} value={l._id}>{l.loadNumber} — {l.shipperName}</option>
              ))}
            </select>
            <select value={chargeForm.chargeType} onChange={(e) => setChargeForm((f) => ({ ...f, chargeType: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100">
              <option value="DETENTION">Detention</option>
              <option value="LAYOVER">Layover</option>
              <option value="FUEL_SURCHARGE">Fuel surcharge</option>
              <option value="ACCESSORIAL">Accessorial</option>
              <option value="LUMPER">Lumper</option>
            </select>
            <input type="number" min="1" required value={chargeForm.amount} onChange={(e) => setChargeForm((f) => ({ ...f, amount: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
            <label className="flex items-center gap-2 text-mist-300">
              <input type="checkbox" checked={chargeForm.billableToCustomer} onChange={(e) => setChargeForm((f) => ({ ...f, billableToCustomer: e.target.checked }))} />
              Bill customer
            </label>
            <label className="flex items-center gap-2 text-mist-300">
              <input type="checkbox" checked={chargeForm.payableToCarrier} onChange={(e) => setChargeForm((f) => ({ ...f, payableToCarrier: e.target.checked }))} />
              Pay carrier
            </label>
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" size="sm" disabled={busy}>{busy ? "Applying…" : "Add load charge"}</Button>
            </div>
          </form>
        </Panel>

        <Panel>
          <PanelHeader
            title="Period close & QuickBooks accounting export"
            description="Reconcile financial period balances or export QuickBooks IIF / JSON journal entries."
            action={
              <a href="/api/finance/accounting-export?format=qbo_iif" download="accounting-export.iif" className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-1.5 text-xs text-mist-100 hover:bg-ink-700">
                Download QBO (.iif)
              </a>
            }
          />
          <form onSubmit={handlePeriodClose} className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2 text-xs">
            <label className="text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Period start</span>
              <input type="date" value={periodForm.startDate} onChange={(e) => setPeriodForm((f) => ({ ...f, startDate: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
            </label>
            <label className="text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Period end</span>
              <input type="date" value={periodForm.endDate} onChange={(e) => setPeriodForm((f) => ({ ...f, endDate: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
            </label>
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" size="sm" disabled={busy}>Run period reconciliation</Button>
            </div>
          </form>
        </Panel>
      </div>

      {aging ? (
        <Panel>
          <PanelHeader title="AR / AP aging schedule" description="Open balances bucketed by days past due." />
          <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 text-xs">
            <div>
              <h3 className="mb-2 font-semibold text-mist-200">Accounts Receivable (Invoices)</h3>
              <p className="text-mist-400">Current: {formatCurrency(aging.ar.buckets.current)} · 1–30d: {formatCurrency(aging.ar.buckets["1_30"])} · 31–60d: {formatCurrency(aging.ar.buckets["31_60"])} · 61–90d: {formatCurrency(aging.ar.buckets["61_90"])} · 90+d: {formatCurrency(aging.ar.buckets["90_plus"])}</p>
            </div>
            <div>
              <h3 className="mb-2 font-semibold text-mist-200">Accounts Payable (Carriers)</h3>
              <p className="text-mist-400">Current: {formatCurrency(aging.ap.buckets.current)} · 1–30d: {formatCurrency(aging.ap.buckets["1_30"])} · 31–60d: {formatCurrency(aging.ap.buckets["31_60"])} · 61–90d: {formatCurrency(aging.ap.buckets["61_90"])} · 90+d: {formatCurrency(aging.ap.buckets["90_plus"])}</p>
            </div>
          </div>
        </Panel>
      ) : null}

      {profitability && ((profitability.byCustomer || []).length > 0 || (profitability.byLane || []).length > 0) ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Panel>
            <PanelHeader title="Profitability by customer" />
            <ul className="divide-y divide-ink-800 px-5 py-2 text-xs">
              {profitability.byCustomer.slice(0, 6).map((c) => (
                <li key={c.customer} className="flex justify-between py-2">
                  <span className="text-mist-200">{c.customer} ({c.loadCount} loads)</span>
                  <span className="font-mono text-pass-400">{formatCurrency(c.margin)} ({c.marginPercent}%)</span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel>
            <PanelHeader title="Profitability by lane" />
            <ul className="divide-y divide-ink-800 px-5 py-2 text-xs">
              {profitability.byLane.slice(0, 6).map((l) => (
                <li key={l.lane} className="flex justify-between py-2">
                  <span className="text-mist-200">{l.lane} ({l.loadCount} loads)</span>
                  <span className="font-mono text-pass-400">{formatCurrency(l.margin)} ({l.marginPercent}%)</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      ) : null}
    </div>
  );
}
