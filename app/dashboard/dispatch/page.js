"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Alert, Button, Panel, PanelHeader, LoadStatusBadge, Chip } from "@/components/ui";
import { MetricCard } from "@/components/dashboard-metric";
import { LoadingState, EmptyState } from "@/components/states";
import { formatDate, formatRoute } from "@/lib/format";
import { useRealtimeEvents } from "@/lib/use-realtime-events";
import { bffFetch } from "@/lib/csrf-client";

export default function DispatchCenterPage() {
  const [board, setBoard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState("active");
  const [trackingModal, setTrackingModal] = useState(null);
  const [trackForm, setTrackForm] = useState({ provider: "SAMSARA", city: "", state: "", lat: "", lng: "", eta: "", driverPhone: "", communicationNote: "" });

  const fetchBoard = useCallback(async () => {
    const res = await fetch("/api/tms/dispatch-board", { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Could not load dispatch board.");
    return data;
  }, []);

  const refresh = useCallback(async () => {
    try {
      setBoard(await fetchBoard());
      setError("");
    } catch (err) {
      setError(err?.message || "Refresh failed.");
    }
  }, [fetchBoard]);

  const { connected: liveConnected } = useRealtimeEvents(refresh);

  useEffect(() => {
    let active = true;
    fetchBoard()
      .then((d) => { if (active) setBoard(d); })
      .catch((err) => { if (active) setError(err?.message || "Could not load dispatch board."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchBoard]);

  async function submitTracking(e) {
    e.preventDefault();
    if (!trackingModal) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await bffFetch(`/api/tms/loads/${encodeURIComponent(trackingModal._id)}/tracking`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: trackForm.provider,
          currentLocation: trackForm.city ? {
            city: trackForm.city,
            state: trackForm.state,
            ...(trackForm.lat ? { lat: Number(trackForm.lat) } : {}),
            ...(trackForm.lng ? { lng: Number(trackForm.lng) } : {}),
          } : undefined,
          eta: trackForm.eta || undefined,
          driverPhone: trackForm.driverPhone || undefined,
          communicationNote: trackForm.communicationNote || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Tracking update failed.");
      setNotice(`Tracking & ETA updated for ${trackingModal.loadNumber}.`);
      setTrackingModal(null);
      await refresh();
    } catch (err) {
      setError(err?.message || "Tracking update failed.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState label="Loading Dispatch Command Center…" />;

  const kpis = board?.kpis || {};
  const listForTab = tab === "unassigned"
    ? (board?.unassignedQueue || [])
    : tab === "atrisk"
      ? (board?.atRiskLoads || [])
      : (board?.loads || []);

  const trackedLoads = (board?.loads || []).filter((l) => l.tracking?.currentLocation?.city);

  return (
    <div className="space-y-6">
      <PanelHeader
        title="Dispatch command center"
        description="Real-time load board, unassigned queue, late-pickup/ETA risk alerts, GPS pings, and driver communications."
        action={
          <div className="flex items-center gap-2">
            <Chip tone={liveConnected ? "pass" : "neutral"}>
              {liveConnected ? "● Live SSE" : "Polling"}
            </Chip>
            <Button size="sm" variant="secondary" onClick={refresh}>Refresh board</Button>
          </div>
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard label="Active loads" value={kpis.totalActive ?? 0} accent="brand" />
        <MetricCard label="Unassigned queue" value={kpis.unassignedCount ?? 0} accent={kpis.unassignedCount > 0 ? "warn" : "pass"} />
        <MetricCard label="In transit / dispatched" value={kpis.inTransitCount ?? 0} accent="brand" />
        <MetricCard label="At-risk / late" value={kpis.atRiskCount ?? 0} accent={kpis.atRiskCount > 0 ? "fail" : "pass"} />
        <MetricCard label="Avg margin" value={`${kpis.avgMarginPct ?? 0}%`} accent="pass" />
      </div>

      <div className="flex flex-wrap gap-2 border-b border-ink-700 pb-2">
        {[
          { id: "active", label: `Active Board (${board?.loads?.length || 0})` },
          { id: "unassigned", label: `Unassigned (${board?.unassignedQueue?.length || 0})` },
          { id: "atrisk", label: `At-Risk Alerts (${board?.atRiskLoads?.length || 0})` },
          { id: "schedule", label: `Pickup / Delivery Schedule (${board?.schedule?.length || 0})` },
          { id: "map", label: `GPS / Map View (${trackedLoads.length})` },
        ].map((t) => (
          <Button key={t.id} size="sm" variant={tab === t.id ? "primary" : "secondary"} onClick={() => setTab(t.id)}>{t.label}</Button>
        ))}
      </div>

      {tab === "schedule" ? (
        <Panel>
          <PanelHeader title="Pickup & delivery schedule" description="Chronological appointment windows across active loads." />
          {(board?.schedule || []).length === 0 ? (
            <EmptyState title="No scheduled stops" description="Create loads with pickup or delivery dates to populate the dispatch calendar." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-ink-700 bg-ink-850 text-left text-[10px] uppercase text-mist-500">
                    <th className="px-4 py-2.5">Load</th>
                    <th className="px-4 py-2.5">Carrier</th>
                    <th className="px-4 py-2.5">Pickup</th>
                    <th className="px-4 py-2.5">Delivery</th>
                    <th className="px-4 py-2.5">Live ETA</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-800">
                  {board.schedule.map((row) => (
                    <tr key={row.loadId}>
                      <td className="px-4 py-2.5 font-mono text-brand-300"><Link href={`/dashboard/loads/${row.loadId}`}>{row.loadNumber}</Link></td>
                      <td className="px-4 py-2.5 text-mist-200">{row.carrierName}</td>
                      <td className="px-4 py-2.5 text-mist-300">{formatDate(row.pickupDate, { withTime: true })}</td>
                      <td className="px-4 py-2.5 text-mist-300">{formatDate(row.deliveryDate, { withTime: true })}</td>
                      <td className="px-4 py-2.5 text-mist-300">{formatDate(row.eta, { withTime: true })}</td>
                      <td className="px-4 py-2.5"><LoadStatusBadge status={row.status} size="sm" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      ) : tab === "map" ? (
        <Panel>
          <PanelHeader title="Live fleet lane visibility" description="GPS coordinates and latest provider pings reported per active shipment." />
          <div className="p-5 space-y-4">
            <svg viewBox="0 0 600 220" role="img" aria-label="Tracked load coordinates visualization" className="w-full rounded-lg border border-ink-700 bg-ink-950">
              <rect x="0" y="0" width="600" height="220" fill="#090d16" />
              <line x1="20" y1="110" x2="580" y2="110" stroke="#1e293b" strokeDasharray="4 4" />
              {trackedLoads.map((l, idx) => {
                const lat = Number(l.tracking?.currentLocation?.lat ?? 39);
                const lng = Number(l.tracking?.currentLocation?.lng ?? -95);
                const x = Math.min(560, Math.max(40, ((lng + 125) / 58) * 520 + 40));
                const y = Math.min(190, Math.max(30, ((50 - lat) / 25) * 160 + 30));
                return (
                  <g key={l._id || idx}>
                    <circle cx={x} cy={y} r="6" fill="#3b82f6" />
                    <text x={x + 10} y={y + 4} fill="#e2e8f0" fontSize="11">{l.loadNumber} ({l.tracking.currentLocation.city})</text>
                  </g>
                );
              })}
              {trackedLoads.length === 0 ? (
                <text x="300" y="114" textAnchor="middle" fill="#64748b" fontSize="13">No active GPS pings recorded yet — update tracking on any load below.</text>
              ) : null}
            </svg>
          </div>
        </Panel>
      ) : (
        <Panel>
          <PanelHeader title={tab === "atrisk" ? "At-risk & late loads" : tab === "unassigned" ? "Unassigned dispatch queue" : "Active dispatch board"} />
          {listForTab.length === 0 ? (
            <EmptyState title="Queue clear" description="No loads currently match this dispatch queue." />
          ) : (
            <ul className="divide-y divide-ink-800 text-xs">
              {listForTab.map((l) => (
                <li key={l._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div>
                    <Link href={`/dashboard/loads/${l._id}`} className="font-mono font-medium text-brand-300 hover:underline">{l.loadNumber}</Link>{" "}
                    <span className="text-mist-200">· {formatRoute(l.origin, l.destination)}</span>
                    {l.riskReason ? <Chip tone="fail" className="ml-2">{l.riskReason}</Chip> : null}
                    {l.tracking?.currentLocation?.city ? (
                      <p className="mt-0.5 text-[11px] text-mist-400">GPS: {l.tracking.currentLocation.city}, {l.tracking.currentLocation.state} · ETA: {formatDate(l.tracking.eta)}</p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <LoadStatusBadge status={l.status} size="sm" />
                    <Button size="sm" variant="secondary" onClick={() => { setTrackingModal(l); setTrackForm({ provider: l.tracking?.provider || "SAMSARA", city: l.tracking?.currentLocation?.city || "", state: l.tracking?.currentLocation?.state || "", lat: l.tracking?.currentLocation?.lat ? String(l.tracking.currentLocation.lat) : "", lng: l.tracking?.currentLocation?.lng ? String(l.tracking.currentLocation.lng) : "", eta: "", driverPhone: l.tracking?.driverPhone || "", communicationNote: "" }); }}>
                      Update GPS / ETA
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {(board?.timeline || []).length > 0 ? (
        <Panel>
          <PanelHeader title="Dispatch activity & communication timeline" description="Latest broker, driver, and carrier check-calls and milestone transitions." />
          <ul className="divide-y divide-ink-800 text-xs">
            {board.timeline.slice(0, 12).map((evt, idx) => (
              <li key={evt._id || idx} className="flex items-center justify-between px-5 py-2.5">
                <span className="text-mist-200"><strong className="font-mono text-mist-100">{evt.load?.loadNumber || "Load"}</strong> — {evt.summary}</span>
                <span className="text-mist-500">{formatDate(evt.occurredAt, { withTime: true })}</span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {trackingModal ? (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form onSubmit={submitTracking} className="w-full max-w-md rounded-lg border border-ink-600 bg-ink-900 p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold text-mist-50">Update GPS, ETA & driver note — {trackingModal.loadNumber}</h2>
            <select value={trackForm.provider} onChange={(e) => setTrackForm((f) => ({ ...f, provider: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-950 px-3 py-2 text-mist-100">
              <option value="SAMSARA">Samsara ELD</option>
              <option value="MOTIVE">Motive / KeepTruckin</option>
              <option value="PROJECT44">project44</option>
              <option value="MANUAL_CHECK_CALL">Manual Check-Call</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Current city" value={trackForm.city} onChange={(e) => setTrackForm((f) => ({ ...f, city: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-950 px-3 py-2 text-mist-100" />
              <input placeholder="State (IN)" value={trackForm.state} onChange={(e) => setTrackForm((f) => ({ ...f, state: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-950 px-3 py-2 text-mist-100" />
              <input placeholder="Lat (optional)" value={trackForm.lat} onChange={(e) => setTrackForm((f) => ({ ...f, lat: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-950 px-3 py-2 text-mist-100" />
              <input placeholder="Lng (optional)" value={trackForm.lng} onChange={(e) => setTrackForm((f) => ({ ...f, lng: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-950 px-3 py-2 text-mist-100" />
            </div>
            <input type="datetime-local" value={trackForm.eta} onChange={(e) => setTrackForm((f) => ({ ...f, eta: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-950 px-3 py-2 text-mist-100" />
            <input placeholder="Driver phone" value={trackForm.driverPhone} onChange={(e) => setTrackForm((f) => ({ ...f, driverPhone: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-950 px-3 py-2 text-mist-100" />
            <textarea rows={2} placeholder="Driver/carrier communication log note" value={trackForm.communicationNote} onChange={(e) => setTrackForm((f) => ({ ...f, communicationNote: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-950 px-3 py-2 text-mist-100" />
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="secondary" onClick={() => setTrackingModal(null)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={busy}>{busy ? "Saving…" : "Save update"}</Button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
