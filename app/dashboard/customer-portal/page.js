"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Chip, Panel, PanelHeader } from "@/components/ui";
import { MetricCard } from "@/components/dashboard-metric";
import { EmptyState, LoadingState } from "@/components/states";
import { formatCurrency, formatDate, formatRoute } from "@/lib/format";

const TABS = [
  { id: "shipments", label: "Active Shipments & Tracking" },
  { id: "invoices", label: "Invoices & Billing" },
  { id: "quotes", label: "Request a Quote" },
];

export default function CustomerPortalPage() {
  const [tab, setTab] = useState("shipments");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [overview, setOverview] = useState(null);
  const [shipments, setShipments] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [selectedTracking, setSelectedTracking] = useState(null);
  const [quoteForm, setQuoteForm] = useState({
    originCity: "",
    originState: "",
    destinationCity: "",
    destinationState: "",
    equipmentType: "DRY_VAN",
    commodity: "",
    targetRate: "",
    notes: "",
  });

  const loadPortalData = useCallback(async () => {
    const [ovRes, shipRes, invRes] = await Promise.all([
      fetch("/api/customer-portal/overview", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
      fetch("/api/customer-portal/shipments", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
      fetch("/api/customer-portal/invoices", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
    ]);
    return { ovRes, shipRes, invRes };
  }, []);

  const refresh = useCallback(async () => {
    try {
      const { ovRes, shipRes, invRes } = await loadPortalData();
      if (ovRes?.kpis) setOverview(ovRes);
      if (Array.isArray(shipRes?.shipments)) setShipments(shipRes.shipments);
      if (Array.isArray(invRes?.invoices)) setInvoices(invRes.invoices);
      setError("");
    } catch (err) {
      setError(err?.message || "Failed to refresh customer portal.");
    }
  }, [loadPortalData]);

  useEffect(() => {
    let active = true;
    loadPortalData()
      .then(({ ovRes, shipRes, invRes }) => {
        if (!active) return;
        if (ovRes?.kpis) setOverview(ovRes);
        if (Array.isArray(shipRes?.shipments)) setShipments(shipRes.shipments);
        if (Array.isArray(invRes?.invoices)) setInvoices(invRes.invoices);
      })
      .catch((err) => {
        if (active) setError(err?.message || "Failed to load customer portal.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [loadPortalData]);

  async function viewTracking(loadId) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/customer-portal/shipments/${encodeURIComponent(loadId)}/tracking`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not load tracking details.");
      setSelectedTracking(data);
    } catch (err) {
      setError(err?.message || "Tracking lookup failed.");
    } finally {
      setBusy(false);
    }
  }

  async function submitQuote(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/customer-portal/quote-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(quoteForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Quote submission failed.");
      setNotice(`Quote request ${data.quote?.quoteNumber || ""} submitted.`);
      setQuoteForm({
        originCity: "",
        originState: "",
        destinationCity: "",
        destinationState: "",
        equipmentType: "DRY_VAN",
        commodity: "",
        targetRate: "",
        notes: "",
      });
      await refresh();
    } catch (err) {
      setError(err?.message || "Quote submission failed.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState label="Loading Customer Self-Service Portal…" />;

  const kpis = overview?.kpis || {};

  return (
    <div className="space-y-6">
      <PanelHeader
        title="Customer self-service portal"
        description="Track active shipments, download BOL & rate documents, review open invoices, and request freight quotes."
        action={<Button size="sm" variant="secondary" onClick={refresh}>Refresh</Button>}
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MetricCard label="Active Shipments" value={kpis.activeShipments ?? 0} />
        <MetricCard label="In Transit" value={kpis.inTransit ?? 0} />
        <MetricCard label="Open Invoices" value={kpis.openInvoices ?? 0} />
        <MetricCard label="Balance Due" value={formatCurrency(kpis.totalBalanceDue ?? 0)} />
      </div>

      <div className="flex flex-wrap gap-2 border-b border-ink-700 pb-3">
        {TABS.map((item) => (
          <Button
            key={item.id}
            size="sm"
            variant={tab === item.id ? "primary" : "secondary"}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {tab === "shipments" ? (
        <Panel>
          <div className="p-5 space-y-4">
            <h3 className="text-sm font-semibold text-mist-100">Shipments ({shipments.length})</h3>
            {shipments.length === 0 ? (
              <EmptyState title="No shipments yet" description="Active and delivered shipments for this brokerage will appear here." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-ink-700 text-mist-400">
                      <th className="py-2 pr-3">Load #</th>
                      <th className="py-2 pr-3">Lane</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Pickup</th>
                      <th className="py-2 pr-3">Delivery</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-800">
                    {shipments.map((s) => (
                      <tr key={s._id} className="text-mist-200">
                        <td className="py-2.5 pr-3 font-mono font-medium">{s.loadNumber}</td>
                        <td className="py-2.5 pr-3">{formatRoute(s.origin, s.destination)}</td>
                        <td className="py-2.5 pr-3"><Chip tone="neutral">{s.status}</Chip></td>
                        <td className="py-2.5 pr-3">{formatDate(s.origin?.pickupDate)}</td>
                        <td className="py-2.5 pr-3">{formatDate(s.destination?.deliveryDate)}</td>
                        <td className="py-2.5 text-right space-x-2">
                          <Button size="sm" variant="secondary" disabled={busy} onClick={() => viewTracking(s._id)}>
                            Track
                          </Button>
                          <a
                            href={`/api/loads/${s._id}/bol`}
                            download={`bol-${s.loadNumber || s._id}.pdf`}
                            className="inline-flex items-center rounded-md border border-ink-700 bg-ink-850 px-2.5 py-1 text-[11px] text-mist-200 hover:bg-ink-700"
                          >
                            BOL PDF
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {selectedTracking ? (
              <div className="mt-4 rounded-lg border border-ink-700 bg-ink-900/60 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-mist-100">
                    Tracking: {selectedTracking.shipment?.loadNumber} ({selectedTracking.shipment?.status})
                  </p>
                  <Button size="sm" variant="secondary" onClick={() => setSelectedTracking(null)}>Close</Button>
                </div>
                <p className="text-xs text-mist-400">
                  Last known location:{" "}
                  {selectedTracking.tracking?.currentLocation?.city
                    ? `${selectedTracking.tracking.currentLocation.city}, ${selectedTracking.tracking.currentLocation.state || ""}`
                    : "Awaiting GPS ping"}
                </p>
                {Array.isArray(selectedTracking.stops) && selectedTracking.stops.length > 0 ? (
                  <ul className="text-xs text-mist-300 space-y-1 pt-1">
                    {selectedTracking.stops.map((st) => (
                      <li key={st._id}>
                        Stop {st.sequence}: {st.stopType} — {st.city}, {st.state} ({st.status})
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
        </Panel>
      ) : null}

      {tab === "invoices" ? (
        <Panel>
          <div className="p-5 space-y-4">
            <h3 className="text-sm font-semibold text-mist-100">Invoices ({invoices.length})</h3>
            {invoices.length === 0 ? (
              <EmptyState title="No invoices found" description="Customer invoices will appear here once issued." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-ink-700 text-mist-400">
                      <th className="py-2 pr-3">Invoice #</th>
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Due Date</th>
                      <th className="py-2 pr-3 text-right">Amount</th>
                      <th className="py-2 text-right">Balance Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-800">
                    {invoices.map((inv) => (
                      <tr key={inv._id} className="text-mist-200">
                        <td className="py-2.5 pr-3 font-mono">{inv.invoiceNumber}</td>
                        <td className="py-2.5 pr-3">{inv.customer?.name || "Customer"}</td>
                        <td className="py-2.5 pr-3"><Chip tone={inv.status === "paid" ? "pass" : "warn"}>{inv.status}</Chip></td>
                        <td className="py-2.5 pr-3">{formatDate(inv.dueDate)}</td>
                        <td className="py-2.5 pr-3 text-right font-mono">{formatCurrency(inv.amountDollars)}</td>
                        <td className="py-2.5 text-right font-mono">{formatCurrency(inv.balanceDueDollars)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Panel>
      ) : null}

      {tab === "quotes" ? (
        <Panel>
          <form onSubmit={submitQuote} className="p-5 space-y-4">
            <h3 className="text-sm font-semibold text-mist-100">Request a Freight Quote</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <input
                className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-100"
                placeholder="Origin City (e.g. Dallas)"
                required
                value={quoteForm.originCity}
                onChange={(e) => setQuoteForm({ ...quoteForm, originCity: e.target.value })}
              />
              <input
                className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-100"
                placeholder="Origin State (e.g. TX)"
                value={quoteForm.originState}
                onChange={(e) => setQuoteForm({ ...quoteForm, originState: e.target.value })}
              />
              <input
                className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-100"
                placeholder="Destination City (e.g. Chicago)"
                required
                value={quoteForm.destinationCity}
                onChange={(e) => setQuoteForm({ ...quoteForm, destinationCity: e.target.value })}
              />
              <input
                className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-100"
                placeholder="Destination State (e.g. IL)"
                value={quoteForm.destinationState}
                onChange={(e) => setQuoteForm({ ...quoteForm, destinationState: e.target.value })}
              />
              <input
                className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-100"
                placeholder="Commodity"
                value={quoteForm.commodity}
                onChange={(e) => setQuoteForm({ ...quoteForm, commodity: e.target.value })}
              />
              <input
                className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-100"
                placeholder="Target Rate (USD)"
                type="number"
                min="0"
                value={quoteForm.targetRate}
                onChange={(e) => setQuoteForm({ ...quoteForm, targetRate: e.target.value })}
              />
            </div>
            <Button type="submit" disabled={busy}>Submit Quote Request</Button>
          </form>
        </Panel>
      ) : null}
    </div>
  );
}
