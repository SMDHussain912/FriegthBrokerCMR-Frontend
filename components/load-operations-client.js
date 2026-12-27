"use client";

/**
 * Load operations console.
 *
 * One surface for the operational lifecycle of a load: ordered stops with
 * appointment windows, carrier tendering, the milestone/exception activity
 * history, and customer rate vs carrier cost with a live margin preview.
 *
 * Every request goes through the Next.js BFF, which resolves the active company
 * from the server session cookie and forwards the verified tenant context; the
 * backend re-checks membership and role. State changes are only possible when
 * the server allows them (stop sequence conflicts and invalid transitions are
 * surfaced as explicit errors rather than being silently corrected).
 */

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Alert, Button, Panel, PanelHeader } from "@/components/ui";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import {
  createLoadEvent,
  createStop,
  createTender,
  deleteStop,
  listLoadEvents,
  listStops,
  listTenders,
  getLoadFinancials,
  setStopStatus,
  updateLoadFinancials,
  updateLoadStatus,
  updateTender,
} from "@/lib/data";

const TABS = [
  { key: "stops", label: "Stops" },
  { key: "tenders", label: "Tenders" },
  { key: "activity", label: "Activity" },
  { key: "financials", label: "Financials" },
];

const LOAD_STATUSES = ["POSTED", "ASSIGNED", "IN_TRANSIT", "DELIVERED", "CANCELLED"];

// Mirrors the server's STOP_TRANSITIONS so the UI only offers legal moves; the
// backend re-validates and remains the authority.
const STOP_TRANSITIONS = {
  pending: ["arrived", "skipped"],
  arrived: ["departed", "skipped"],
  departed: ["completed"],
  completed: [],
  skipped: [],
};

const STOP_STATUS_LABEL = {
  pending: "Pending",
  arrived: "Arrived",
  departed: "Departed",
  completed: "Completed",
  skipped: "Skipped",
};

const EVENT_TYPES = ["milestone", "exception", "note", "status_change", "financial", "dispatch", "tender", "stop_added"];

const TENDER_STATUSES = ["accepted", "rejected", "cancelled", "expired"];

const inputClass =
  "w-full rounded-md border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-100 placeholder:text-mist-600 focus:border-brand-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40";

const money = (value) =>
  value === undefined || value === null
    ? "—"
    : Number(value).toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 2 });

const dateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
};

function Field({ label, required = false, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-mist-400">
        {label}
        {required ? <span className="ml-1 text-brand-300">*</span> : null}
      </span>
      {children}
    </label>
  );
}

export function LoadOperationsClient({ load, carriers }) {
  const [tab, setTab] = useState("stops");
  const [stops, setStops] = useState([]);
  const [tenders, setTenders] = useState([]);
  const [events, setEvents] = useState([]);
  const [financials, setFinancials] = useState(null);
  const [loadedKey, setLoadedKey] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const tabRefs = useRef({});
  const baseId = useId();

  const loadId = load?.id ?? load?._id;

  const [stopForm, setStopForm] = useState({
    sequence: "1",
    type: "pickup",
    name: "",
    address: "",
    appointmentStart: "",
    appointmentEnd: "",
    notes: "",
  });
  const [tenderForm, setTenderForm] = useState({ carrierId: "", rateOffered: "", notes: "" });
  const [eventForm, setEventForm] = useState({ type: "note", summary: "" });
  const [financeForm, setFinanceForm] = useState({ customerRate: "", carrierCost: "", accessorials: "", notes: "" });
  const [statusForm, setStatusForm] = useState({ status: load?.status || "POSTED", reason: "" });

  // Derived loading state: the effect only writes state from async callbacks,
  // so the request key acts as the single source of "has this view loaded".
  const requestKey = `${loadId}:${refreshKey}`;
  const loading = loadedKey !== requestKey;
  const visibleError = error?.requestKey === requestKey ? error : null;

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([listStops(loadId), listTenders(loadId), listLoadEvents(loadId), getLoadFinancials(loadId)])
      .then(([stopList, tenderList, eventList, financial]) => {
        if (controller.signal.aborted) return;
        setStops(stopList);
        setTenders(tenderList);
        setEvents(eventList);
        setFinancials(financial);
        if (financial) {
          setFinanceForm({
            customerRate: financial.customerRate === 0 ? "" : String(financial.customerRate),
            carrierCost: financial.carrierCost === 0 ? "" : String(financial.carrierCost),
            accessorials: financial.accessorials === 0 ? "" : String(financial.accessorials),
            notes: financial.notes || "",
          });
        }
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setError({ message: cause instanceof Error ? cause.message : "Could not load operations data.", requestKey });
        setLoadedKey(requestKey);
      });
    return () => controller.abort();
  }, [loadId, requestKey]);

  const activeTab = useMemo(() => TABS.find((entry) => entry.key === tab) ?? TABS[0], [tab]);

  const run = async (action, successMessage) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      if (successMessage) setNotice(successMessage);
      setRefreshKey((current) => current + 1);
    } catch (cause) {
      setError({
        message: cause instanceof Error ? cause.message : "Operation failed.",
        requestKey,
      });
    } finally {
      setBusy(false);
    }
  };

  const onTabKeyDown = (event) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const index = TABS.findIndex((entry) => entry.key === tab);
    const delta = event.key === "ArrowRight" ? 1 : -1;
    const next = TABS[(index + delta + TABS.length) % TABS.length];
    setTab(next.key);
    tabRefs.current[next.key]?.focus();
  };

  const previewMargin = useMemo(() => {
    const revenue = Number(financeForm.customerRate || 0) + Number(financeForm.accessorials || 0);
    const margin = revenue - Number(financeForm.carrierCost || 0);
    return { revenue, margin, marginPct: revenue > 0 ? Number(((margin / revenue) * 100).toFixed(2)) : 0 };
  }, [financeForm]);

  const sortedStops = useMemo(
    () => [...stops].sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0)),
    [stops]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-mist-50">Load {load?.loadNumber || loadId}</h1>
          <p className="mt-1 text-xs text-mist-400">
            Stops, tendering, milestones and margin for this load. Status:{" "}
            <span className="font-mono uppercase text-mist-200">{load?.status || "—"}</span>
          </p>
        </div>
        <Link
          href="/dashboard/loads"
          className="rounded-md border border-ink-700 px-3 py-1.5 text-xs text-mist-200 hover:bg-ink-850 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
        >
          Back to loads
        </Link>
      </div>

      {visibleError ? <Alert type="error">{visibleError.message}</Alert> : null}
      {notice ? <Alert type="success">{notice}</Alert> : null}

      <div role="tablist" aria-label="Load sections" onKeyDown={onTabKeyDown} className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
        {TABS.map((entry) => {
          const selected = entry.key === tab;
          return (
            <button
              key={entry.key}
              ref={(node) => {
                tabRefs.current[entry.key] = node;
              }}
              role="tab"
              type="button"
              id={`${baseId}-tab-${entry.key}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${entry.key}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setTab(entry.key)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                selected
                  ? "bg-brand-500/15 text-brand-200 ring-1 ring-brand-500/40"
                  : "text-mist-400 hover:bg-ink-850 hover:text-mist-200"
              }`}
            >
              {entry.label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`${baseId}-panel-${activeTab.key}`}
        aria-labelledby={`${baseId}-tab-${activeTab.key}`}
        className="grid gap-5 xl:grid-cols-3"
      >
        <Panel className="xl:col-span-2">
          {loading ? <LoadingState label="Loading operations…" /> : null}

          {!loading && tab === "stops" ? (
            sortedStops.length === 0 ? (
              <EmptyState
                title="No stops yet"
                description="Add the pickup and delivery stops so appointments and progress can be tracked."
              />
            ) : (
              <ol className="divide-y divide-ink-850">
                {sortedStops.map((stop) => {
                  const next = STOP_TRANSITIONS[stop.status] || [];
                  return (
                    <li key={stop.id ?? stop._id} className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs text-mist-100">
                            <span className="mr-2 font-mono text-[11px] text-mist-500">#{stop.sequence}</span>
                            <span className="font-medium uppercase tracking-wide text-brand-300">{stop.type}</span>
                            {stop.name ? <span className="ml-2 text-mist-300">{stop.name}</span> : null}
                          </p>
                          <p className="mt-1 text-[11px] text-mist-500">
                            {dateTime(stop.appointmentStart)}
                            {stop.appointmentEnd ? ` → ${dateTime(stop.appointmentEnd)}` : ""}
                          </p>
                          <p className="mt-1 text-[11px]">
                            <span className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-mist-300">
                              {STOP_STATUS_LABEL[stop.status] || stop.status}
                            </span>
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {next.map((status) => (
                            <Button
                              key={status}
                              size="sm"
                              variant={status === "skipped" ? "ghost" : "primary"}
                              disabled={busy}
                              onClick={() =>
                                run(() => setStopStatus(stop.id ?? stop._id, status, ""), `Stop ${stop.sequence} → ${status}.`)
                              }
                            >
                              {STOP_STATUS_LABEL[status] || status}
                            </Button>
                          ))}
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={busy}
                            onClick={() => run(() => deleteStop(stop.id ?? stop._id), `Stop ${stop.sequence} removed.`)}
                          >
                            Delete
                          </Button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )
          ) : null}

          {!loading && tab === "tenders" ? (
            tenders.length === 0 ? (
              <EmptyState title="No tenders yet" description="Tender this load to a vetted carrier from your company." />
            ) : (
              <ul className="divide-y divide-ink-850">
                {tenders.map((tender) => {
                  const carrierName = tender.carrier?.legalName || tender.carrier || "—";
                  const canRespond = tender.status === "tendered";
                  return (
                    <li key={tender.id ?? tender._id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                      <div>
                        <p className="text-xs text-mist-100">{carrierName}</p>
                        <p className="mt-1 text-[11px] text-mist-500">
                          {tender.rateOffered ? `${money(tender.rateOffered)} · ` : ""}
                          {dateTime(tender.createdAt)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-mist-300">
                          {tender.status}
                        </span>
                        {canRespond
                          ? TENDER_STATUSES.map((status) => (
                              <Button
                                key={status}
                                size="sm"
                                variant={status === "accepted" ? "primary" : "ghost"}
                                disabled={busy}
                                onClick={() => run(() => updateTender(tender.id ?? tender._id, status), `Tender ${status}.`)}
                              >
                                {status}
                              </Button>
                            ))
                          : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )
          ) : null}

          {!loading && tab === "activity" ? (
            events.length === 0 ? (
              <EmptyState title="No activity yet" description="Milestones, exceptions and notes recorded against this load appear here." />
            ) : (
              <ol className="divide-y divide-ink-850">
                {events.map((event) => (
                  <li key={event.id ?? event._id} className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-mist-100">{event.summary || event.type}</p>
                      <span className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-mist-300">
                        {String(event.type).replace(/_/g, " ")}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-mist-500">{dateTime(event.occurredAt)}</p>
                  </li>
                ))}
              </ol>
            )
          ) : null}

          {!loading && tab === "financials" ? (
            <div className="grid gap-3 px-4 py-4 sm:grid-cols-3">
              <DataPoint label="Revenue" value={money(financials?.revenue)} />
              <DataPoint label="Carrier cost" value={money(financials?.carrierCost)} />
              <DataPoint label="Margin" value={`${money(financials?.margin)} (${financials?.marginPct ?? 0}%)`} />
            </div>
          ) : null}
        </Panel>

        <div className="space-y-5">
          {tab === "stops" ? (
            <Panel>
              <PanelHeader title="Add stop" description="Sequence must be unique within the load." />
              <form
                className="space-y-3 px-4 py-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  run(
                    () =>
                      createStop(loadId, {
                        sequence: Number(stopForm.sequence),
                        type: stopForm.type,
                        name: stopForm.name || undefined,
                        address: stopForm.address
                          ? {
                              line1: stopForm.address,
                            }
                          : undefined,
                        appointmentStart: stopForm.appointmentStart || undefined,
                        appointmentEnd: stopForm.appointmentEnd || undefined,
                        notes: stopForm.notes || undefined,
                      }),
                    "Stop added."
                  );
                }}
              >
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Sequence" required>
                    <input
                      type="number"
                      min="1"
                      className={inputClass}
                      value={stopForm.sequence}
                      onChange={(event) => setStopForm({ ...stopForm, sequence: event.target.value })}
                      required
                    />
                  </Field>
                  <Field label="Type">
                    <select
                      className={inputClass}
                      value={stopForm.type}
                      onChange={(event) => setStopForm({ ...stopForm, type: event.target.value })}
                    >
                      <option value="pickup">Pickup</option>
                      <option value="delivery">Delivery</option>
                      <option value="stop">Stop</option>
                    </select>
                  </Field>
                </div>
                <Field label="Name">
                  <input
                    className={inputClass}
                    value={stopForm.name}
                    onChange={(event) => setStopForm({ ...stopForm, name: event.target.value })}
                    placeholder="Shipper / consignee"
                  />
                </Field>
                <Field label="Address line 1">
                  <input
                    className={inputClass}
                    value={stopForm.address}
                    onChange={(event) => setStopForm({ ...stopForm, address: event.target.value })}
                  />
                </Field>
                <div className="grid grid-cols-1 gap-3">
                  <Field label="Appointment start">
                    <input
                      type="datetime-local"
                      className={inputClass}
                      value={stopForm.appointmentStart}
                      onChange={(event) => setStopForm({ ...stopForm, appointmentStart: event.target.value })}
                    />
                  </Field>
                  <Field label="Appointment end">
                    <input
                      type="datetime-local"
                      className={inputClass}
                      value={stopForm.appointmentEnd}
                      onChange={(event) => setStopForm({ ...stopForm, appointmentEnd: event.target.value })}
                    />
                  </Field>
                </div>
                <Field label="Notes">
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={stopForm.notes}
                    onChange={(event) => setStopForm({ ...stopForm, notes: event.target.value })}
                  />
                </Field>
                <Button type="submit" disabled={busy} className="w-full">
                  {busy ? "Saving…" : "Add stop"}
                </Button>
              </form>
            </Panel>
          ) : null}

          {tab === "tenders" ? (
            <Panel>
              <PanelHeader title="Tender to carrier" description="Only POSTED loads can be tendered." />
              <form
                className="space-y-3 px-4 py-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  run(
                    () =>
                      createTender(loadId, {
                        carrierId: tenderForm.carrierId,
                        rateOffered: tenderForm.rateOffered === "" ? undefined : Number(tenderForm.rateOffered),
                        notes: tenderForm.notes || undefined,
                      }),
                    "Tender created."
                  );
                }}
              >
                <Field label="Carrier" required>
                  <select
                    className={inputClass}
                    value={tenderForm.carrierId}
                    onChange={(event) => setTenderForm({ ...tenderForm, carrierId: event.target.value })}
                    required
                  >
                    <option value="">Select a carrier…</option>
                    {carriers.map((carrier) => (
                      <option key={carrier.id ?? carrier._id} value={carrier.id ?? carrier._id}>
                        {carrier.legalName || carrier.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Rate offered (USD)">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className={inputClass}
                    required
                    value={tenderForm.rateOffered}
                    onChange={(event) => setTenderForm({ ...tenderForm, rateOffered: event.target.value })}
                  />
                </Field>
                <Field label="Notes">
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={tenderForm.notes}
                    onChange={(event) => setTenderForm({ ...tenderForm, notes: event.target.value })}
                  />
                </Field>
                <Button type="submit" disabled={busy || carriers.length === 0} className="w-full">
                  {busy ? "Saving…" : "Tender load"}
                </Button>
                {carriers.length === 0 ? (
                  <p className="text-[11px] text-mist-500">No carriers available in this company yet.</p>
                ) : null}
              </form>
            </Panel>
          ) : null}

          {tab === "activity" ? (
            <Panel>
              <PanelHeader title="Log activity" description="Milestones, exceptions and dispatch notes." />
              <form
                className="space-y-3 px-4 py-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  run(
                    () =>
                      createLoadEvent(loadId, {
                        type: eventForm.type,
                        summary: eventForm.summary,
                      }),
                    "Activity logged."
                  );
                }}
              >
                <Field label="Type">
                  <select
                    className={inputClass}
                    value={eventForm.type}
                    onChange={(event) => setEventForm({ ...eventForm, type: event.target.value })}
                  >
                    {EVENT_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type.replace(/_/g, " ")}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Summary" required>
                  <input
                    className={inputClass}
                    value={eventForm.summary}
                    onChange={(event) => setEventForm({ ...eventForm, summary: event.target.value })}
                    required
                  />
                </Field>
                <Button type="submit" disabled={busy} className="w-full">
                  {busy ? "Saving…" : "Log activity"}
                </Button>
              </form>
            </Panel>
          ) : null}

          {tab === "financials" ? (
            <Panel>
              <PanelHeader title="Financials" description="Revenue = customer rate + accessorials; margin = revenue − carrier cost." />
              <form
                className="space-y-3 px-4 py-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  const payload = {};
                  if (financeForm.customerRate !== "") payload.customerRate = Number(financeForm.customerRate);
                  if (financeForm.carrierCost !== "") payload.carrierCost = Number(financeForm.carrierCost);
                  if (financeForm.accessorials !== "") payload.accessorials = Number(financeForm.accessorials);
                  payload.notes = financeForm.notes || "";
                  run(() => updateLoadFinancials(loadId, payload), "Financials saved.");
                }}
              >
                <Field label="Customer rate (USD)">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className={inputClass}
                    value={financeForm.customerRate}
                    onChange={(event) => setFinanceForm({ ...financeForm, customerRate: event.target.value })}
                  />
                </Field>
                <Field label="Carrier cost (USD)">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className={inputClass}
                    value={financeForm.carrierCost}
                    onChange={(event) => setFinanceForm({ ...financeForm, carrierCost: event.target.value })}
                  />
                </Field>
                <Field label="Accessorials (USD)">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className={inputClass}
                    value={financeForm.accessorials}
                    onChange={(event) => setFinanceForm({ ...financeForm, accessorials: event.target.value })}
                  />
                </Field>
                <div className="rounded-md border border-ink-800 bg-ink-900 px-3 py-2 text-[11px]">
                  <p className="text-mist-400">Preview</p>
                  <p className="mt-1 text-mist-200">
                    Revenue {money(previewMargin.revenue)} · Margin {money(previewMargin.margin)} ({previewMargin.marginPct}%)
                  </p>
                </div>
                <Field label="Notes">
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={financeForm.notes}
                    onChange={(event) => setFinanceForm({ ...financeForm, notes: event.target.value })}
                  />
                </Field>
                <Button type="submit" disabled={busy} className="w-full">
                  {busy ? "Saving…" : "Save financials"}
                </Button>
              </form>
            </Panel>
          ) : null}

          <Panel>
            <PanelHeader title="Load status" description="Changing status records a milestone in the activity history." />
            <form
              className="space-y-3 px-4 py-4"
              onSubmit={(event) => {
                event.preventDefault();
                run(() => updateLoadStatus(loadId, statusForm.status, statusForm.reason || undefined), "Load status updated.");
              }}
            >
              <Field label="Status">
                <select
                  className={inputClass}
                  value={statusForm.status}
                  onChange={(event) => setStatusForm({ ...statusForm, status: event.target.value })}
                >
                  {LOAD_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Reason">
                <input
                  className={inputClass}
                  value={statusForm.reason}
                  onChange={(event) => setStatusForm({ ...statusForm, reason: event.target.value })}
                />
              </Field>
              <Button type="submit" disabled={busy} className="w-full" variant="secondary">
                {busy ? "Saving…" : "Update status"}
              </Button>
            </form>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function DataPoint({ label, value }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wide text-mist-500">{label}</p>
      <p className="mt-1 text-sm text-mist-100">{value}</p>
    </div>
  );
}