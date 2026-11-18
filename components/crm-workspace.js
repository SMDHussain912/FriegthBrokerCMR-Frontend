"use client";

/**
 * CRM workspace.
 *
 * One company-scoped surface for shippers/customers, contacts and communication
 * history, the sales pipeline (leads → opportunities), quotes and rate
 * agreements. All reads and writes go through the Next.js BFF, which resolves
 * the active company from the server session cookie and forwards the verified
 * context; the backend enforces membership and role checks.
 *
 * Accessibility: the tab strip is a real ARIA tablist with keyboard arrow
 * navigation, every form control has a label, and all async regions announce
 * their state through `role="status"` / `role="alert"`.
 */

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Alert, Button, Panel, PanelHeader } from "@/components/ui";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import {
  addCrmActivity,
  createCrmRecord,
  deleteCrmRecord,
  listCrm,
  updateCrmRecord,
} from "@/lib/data";

const TABS = [
  { key: "customers", label: "Customers", entity: "customer" },
  { key: "contacts", label: "Contacts", entity: "contact" },
  { key: "leads", label: "Leads", entity: "lead" },
  { key: "opportunities", label: "Opportunities", entity: "opportunity" },
  { key: "quotes", label: "Quotes", entity: "quote" },
  { key: "rateAgreements", label: "Rate agreements", entity: "rateAgreement" },
];

const STAGES = {
  leads: ["new", "qualified", "proposal", "negotiation", "won", "lost"],
  opportunities: ["qualification", "discovery", "proposal", "negotiation", "closed_won", "closed_lost"],
};

const EMPTY_FORMS = {
  customers: { name: "", type: "customer", status: "active", email: "", phone: "", paymentTerms: "" },
  contacts: { name: "", email: "", phone: "", title: "", customer: "" },
  leads: { name: "", companyName: "", email: "", phone: "", stage: "new", estimatedValue: "" },
  opportunities: { name: "", stage: "qualification", amount: "", probability: "", expectedCloseDate: "" },
  quotes: { customer: "", status: "draft", lineItem: { description: "", quantity: "1", rate: "" } },
  rateAgreements: { name: "", status: "draft", effectiveDate: "", expirationDate: "", paymentTerms: "" },
};

const COLUMNS = {
  customers: [
    { key: "name", header: "Name" },
    { key: "type", header: "Type" },
    { key: "email", header: "Email" },
    { key: "phone", header: "Phone" },
    { key: "status", header: "Status" },
  ],
  contacts: [
    { key: "name", header: "Name" },
    { key: "title", header: "Title" },
    { key: "email", header: "Email" },
    { key: "phone", header: "Phone" },
    { key: "communications", header: "Comms" },
  ],
  leads: [
    { key: "name", header: "Lead" },
    { key: "companyName", header: "Company" },
    { key: "stage", header: "Stage" },
    { key: "estimatedValue", header: "Value" },
  ],
  opportunities: [
    { key: "name", header: "Opportunity" },
    { key: "stage", header: "Stage" },
    { key: "amount", header: "Amount" },
    { key: "probability", header: "Probability" },
  ],
  quotes: [
    { key: "quoteNumber", header: "Quote" },
    { key: "status", header: "Status" },
    { key: "total", header: "Total" },
    { key: "validUntil", header: "Valid until" },
  ],
  rateAgreements: [
    { key: "name", header: "Agreement" },
    { key: "status", header: "Status" },
    { key: "effectiveDate", header: "Effective" },
    { key: "expirationDate", header: "Expires" },
  ],
};

const money = (value) =>
  value === undefined || value === null || value === ""
    ? "—"
    : Number(value).toLocaleString(undefined, { style: "currency", currency: "USD" });

const shortDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
};

const cellValue = (record, column) => {
  const raw = record[column.key];
  if (column.key === "estimatedValue" || column.key === "amount" || column.key === "total") {
    return money(raw);
  }
  if (column.key === "probability") return raw === undefined || raw === null ? "—" : `${raw}%`;
  if (column.key === "communications") {
    return Array.isArray(raw) ? `${raw.length}` : "0";
  }
  if (column.key === "validUntil" || column.key === "effectiveDate" || column.key === "expirationDate") {
    return shortDate(raw);
  }
  if (raw === undefined || raw === null || raw === "") return "—";
  return String(raw);
};

function buildPayload(tab, form, customers) {
  switch (tab) {
    case "customers":
      return {
        name: form.name,
        type: form.type,
        status: form.status,
        email: form.email || undefined,
        phone: form.phone || undefined,
        paymentTerms: form.paymentTerms || undefined,
      };
    case "contacts":
      return {
        name: form.name,
        title: form.title || undefined,
        email: form.email || undefined,
        phone: form.phone || undefined,
        customer: form.customer || undefined,
      };
    case "leads":
      return {
        name: form.name,
        companyName: form.companyName || undefined,
        email: form.email || undefined,
        phone: form.phone || undefined,
        stage: form.stage,
        estimatedValue: form.estimatedValue === "" ? undefined : Number(form.estimatedValue),
      };
    case "opportunities":
      return {
        name: form.name,
        stage: form.stage,
        amount: form.amount === "" ? undefined : Number(form.amount),
        probability: form.probability === "" ? undefined : Number(form.probability),
        expectedCloseDate: form.expectedCloseDate || undefined,
      };
    case "quotes":
      return {
        customer: form.customer || undefined,
        status: form.status,
        lineItems: [
          {
            description: form.lineItem.description || "Freight",
            quantity: Number(form.lineItem.quantity || 1),
            rate: Number(form.lineItem.rate || 0),
          },
        ],
      };
    case "rateAgreements":
      return {
        name: form.name,
        status: form.status,
        effectiveDate: form.effectiveDate || undefined,
        expirationDate: form.expirationDate || undefined,
        paymentTerms: form.paymentTerms || undefined,
      };
    default:
      return {};
  }
}

export function CrmWorkspace() {
  const [tab, setTab] = useState("customers");
  const [records, setRecords] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loadedKey, setLoadedKey] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [forms, setForms] = useState(EMPTY_FORMS);
  const [refreshKey, setRefreshKey] = useState(0);
  const tabRefs = useRef({});
  const baseId = useId();

  const activeTab = useMemo(() => TABS.find((entry) => entry.key === tab) ?? TABS[0], [tab]);
  const form = forms[tab];

  // Loading is derived from the request key rather than a flag set inside the
  // effect body: the effect only ever writes state from async callbacks.
  const requestKey = `${tab}:${refreshKey}`;
  const loading = loadedKey !== requestKey;
  const visibleError = error?.requestKey === requestKey ? error : null;

  useEffect(() => {
    const controller = new AbortController();
    listCrm(tab)
      .then((body) => {
        if (controller.signal.aborted) return;
        const collection =
          body.customers ?? body.contacts ?? body.leads ?? body.opportunities ?? body.quotes ?? body.rateAgreements ?? [];
        setRecords(collection);
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setRecords([]);
        setError({ message: cause instanceof Error ? cause.message : "Could not load CRM records.", requestKey });
        setLoadedKey(requestKey);
      });
    return () => controller.abort();
  }, [tab, requestKey]);

  useEffect(() => {
    const controller = new AbortController();
    listCrm("customers")
      .then((body) => {
        if (controller.signal.aborted) return;
        setCustomers(body.customers ?? []);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setCustomers([]);
      });
    return () => controller.abort();
  }, [records]);

  const refresh = () => setRefreshKey((current) => current + 1);

  const updateForm = (patch) => setForms((current) => ({ ...current, [tab]: { ...current[tab], ...patch } }));

  const onSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await createCrmRecord(tab, buildPayload(tab, form, customers));
      setForms((current) => ({ ...current, [tab]: { ...EMPTY_FORMS[tab] } }));
      setNotice(`${activeTab.entity} created.`);
      refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create record.");
    } finally {
      setBusy(false);
    }
  };

  const onAdvance = async (record, value) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await updateCrmRecord(tab, record.id ?? record._id, { [tab === "quotes" || tab === "rateAgreements" ? "status" : "stage"]: value });
      setNotice(`${activeTab.entity} updated.`);
      refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update record.");
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (record) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await deleteCrmRecord(tab, record.id ?? record._id);
      setNotice(`${activeTab.entity} deleted.`);
      refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete record.");
    } finally {
      setBusy(false);
    }
  };

  const onLogActivity = async (record) => {
    const summary = window.prompt(`Log ${activeTab.entity} activity summary:`);
    if (!summary) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await addCrmActivity(tab, record.id ?? record._id, {
        type: tab === "contacts" ? "call" : "follow_up",
        subject: summary.slice(0, 200),
      });
      setNotice("Activity logged.");
      refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not log activity.");
    } finally {
      setBusy(false);
    }
  };

  const onTabKeyDown = (event) => {
    const index = TABS.findIndex((entry) => entry.key === tab);
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const delta = event.key === "ArrowRight" ? 1 : -1;
    const next = TABS[(index + delta + TABS.length) % TABS.length];
    setTab(next.key);
    tabRefs.current[next.key]?.focus();
  };

  const stages = STAGES[tab];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-mist-50">CRM</h1>
        <p className="mt-1 text-xs text-mist-400">
          Shippers and customers, contacts and communication history, pipeline, quotes and rate agreements for the active company.
        </p>
      </div>

      {visibleError ? <Alert type="error">{visibleError.message}</Alert> : null}
      {notice ? <Alert type="success">{notice}</Alert> : null}

      <div
        role="tablist"
        aria-label="CRM sections"
        onKeyDown={onTabKeyDown}
        className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1"
      >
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
          <PanelHeader
            title={`${activeTab.label} (${records.length})`}
            description={`Company-scoped ${activeTab.label.toLowerCase()} records.`}
          />
          {loading ? (
            <LoadingState label={`Loading ${activeTab.label.toLowerCase()}…`} />
          ) : records.length === 0 ? (
            <EmptyState
              title={`No ${activeTab.label.toLowerCase()} yet`}
              description="Create the first record with the form on the right. Records are only visible to members of the active company."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] text-left text-xs">
                <caption className="sr-only">{activeTab.label} for the active company</caption>
                <thead>
                  <tr className="border-b border-ink-800 text-[10px] uppercase tracking-wide text-mist-500">
                    {COLUMNS[tab].map((column) => (
                      <th key={column.key} scope="col" className="px-4 py-2 font-medium">
                        {column.header}
                      </th>
                    ))}
                    <th scope="col" className="px-4 py-2 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-850">
                  {records.map((record) => (
                    <tr key={record.id ?? record._id} className="align-top hover:bg-ink-850/50">
                      {COLUMNS[tab].map((column) => (
                        <td key={column.key} className="px-4 py-2.5 text-mist-200">
                          {cellValue(record, column)}
                        </td>
                      ))}
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {["customers", "contacts", "leads", "opportunities"].includes(tab) ? (
                            <Button size="sm" variant="ghost" disabled={busy} onClick={() => onLogActivity(record)}>
                              Log
                            </Button>
                          ) : null}
                          {stages ? (
                            <select
                              aria-label={`Change stage for ${record.name ?? record.quoteNumber ?? "record"}`}
                              className="rounded-md border border-ink-700 bg-ink-900 px-2 py-1 text-[11px] text-mist-200"
                              value={record.stage ?? "new"}
                              disabled={busy}
                              onChange={(event) => onAdvance(record, event.target.value)}
                            >
                              {stages.map((stage) => (
                                <option key={stage} value={stage}>
                                  {stage}
                                </option>
                              ))}
                            </select>
                          ) : null}
                          {["customers", "contacts", "leads", "opportunities"].includes(tab) ? (
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={busy}
                              onClick={() => onDelete(record)}
                            >
                              Delete
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel className="h-fit">
          <PanelHeader title={`New ${activeTab.entity}`} description="Fields marked required are validated by the backend." />
          <form onSubmit={onSubmit} className="space-y-3 px-4 py-4">
            {tab === "customers" ? (
              <>
                <Field label="Name" required>
                  <input className={inputClass} value={form.name} onChange={(e) => updateForm({ name: e.target.value })} required />
                </Field>
                <Field label="Type">
                  <select className={inputClass} value={form.type} onChange={(e) => updateForm({ type: e.target.value })}>
                    <option value="customer">Customer</option>
                    <option value="shipper">Shipper</option>
                    <option value="consignee">Consignee</option>
                    <option value="both">Customer & shipper</option>
                  </select>
                </Field>
                <Field label="Email">
                  <input type="email" className={inputClass} value={form.email} onChange={(e) => updateForm({ email: e.target.value })} />
                </Field>
                <Field label="Phone">
                  <input className={inputClass} value={form.phone} onChange={(e) => updateForm({ phone: e.target.value })} />
                </Field>
                <Field label="Payment terms">
                  <input className={inputClass} value={form.paymentTerms} onChange={(e) => updateForm({ paymentTerms: e.target.value })} placeholder="Net 30" />
                </Field>
              </>
            ) : null}

            {tab === "contacts" ? (
              <>
                <Field label="Name" required>
                  <input className={inputClass} value={form.name} onChange={(e) => updateForm({ name: e.target.value })} required />
                </Field>
                <Field label="Customer">
                  <select className={inputClass} value={form.customer} onChange={(e) => updateForm({ customer: e.target.value })}>
                    <option value="">Unassigned</option>
                    {customers.map((customer) => (
                      <option key={customer.id ?? customer._id} value={customer.id ?? customer._id}>
                        {customer.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Title">
                  <input className={inputClass} value={form.title} onChange={(e) => updateForm({ title: e.target.value })} />
                </Field>
                <Field label="Email">
                  <input type="email" className={inputClass} value={form.email} onChange={(e) => updateForm({ email: e.target.value })} />
                </Field>
                <Field label="Phone">
                  <input className={inputClass} value={form.phone} onChange={(e) => updateForm({ phone: e.target.value })} />
                </Field>
              </>
            ) : null}

            {tab === "leads" ? (
              <>
                <Field label="Lead name" required>
                  <input className={inputClass} value={form.name} onChange={(e) => updateForm({ name: e.target.value })} required />
                </Field>
                <Field label="Company">
                  <input className={inputClass} value={form.companyName} onChange={(e) => updateForm({ companyName: e.target.value })} />
                </Field>
                <Field label="Stage">
                  <select className={inputClass} value={form.stage} onChange={(e) => updateForm({ stage: e.target.value })}>
                    {STAGES.leads.map((stage) => (
                      <option key={stage} value={stage}>
                        {stage}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Estimated value">
                  <input type="number" min="0" step="0.01" className={inputClass} value={form.estimatedValue} onChange={(e) => updateForm({ estimatedValue: e.target.value })} />
                </Field>
              </>
            ) : null}

            {tab === "opportunities" ? (
              <>
                <Field label="Opportunity" required>
                  <input className={inputClass} value={form.name} onChange={(e) => updateForm({ name: e.target.value })} required />
                </Field>
                <Field label="Stage">
                  <select className={inputClass} value={form.stage} onChange={(e) => updateForm({ stage: e.target.value })}>
                    {STAGES.opportunities.map((stage) => (
                      <option key={stage} value={stage}>
                        {stage}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Amount">
                  <input type="number" min="0" step="0.01" className={inputClass} value={form.amount} onChange={(e) => updateForm({ amount: e.target.value })} />
                </Field>
                <Field label="Probability %">
                  <input type="number" min="0" max="100" className={inputClass} value={form.probability} onChange={(e) => updateForm({ probability: e.target.value })} />
                </Field>
              </>
            ) : null}

            {tab === "quotes" ? (
              <>
                <Field label="Customer">
                  <select className={inputClass} value={form.customer} onChange={(e) => updateForm({ customer: e.target.value })}>
                    <option value="">Unassigned</option>
                    {customers.map((customer) => (
                      <option key={customer.id ?? customer._id} value={customer.id ?? customer._id}>
                        {customer.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Description">
                  <input
                    className={inputClass}
                    value={form.lineItem.description}
                    onChange={(e) => updateForm({ lineItem: { ...form.lineItem, description: e.target.value } })}
                    placeholder="Lane or service"
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Quantity">
                    <input
                      type="number"
                      min="1"
                      className={inputClass}
                      value={form.lineItem.quantity}
                      onChange={(e) => updateForm({ lineItem: { ...form.lineItem, quantity: e.target.value } })}
                    />
                  </Field>
                  <Field label="Rate (USD)">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputClass}
                      value={form.lineItem.rate}
                      onChange={(e) => updateForm({ lineItem: { ...form.lineItem, rate: e.target.value } })}
                    />
                  </Field>
                </div>
              </>
            ) : null}

            {tab === "rateAgreements" ? (
              <>
                <Field label="Agreement name" required>
                  <input className={inputClass} value={form.name} onChange={(e) => updateForm({ name: e.target.value })} required />
                </Field>
                <Field label="Status">
                  <select className={inputClass} value={form.status} onChange={(e) => updateForm({ status: e.target.value })}>
                    {["draft", "active", "expired", "terminated"].map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Effective date">
                  <input type="date" className={inputClass} value={form.effectiveDate} onChange={(e) => updateForm({ effectiveDate: e.target.value })} />
                </Field>
                <Field label="Expiration date">
                  <input type="date" className={inputClass} value={form.expirationDate} onChange={(e) => updateForm({ expirationDate: e.target.value })} />
                </Field>
              </>
            ) : null}

            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Saving…" : `Create ${activeTab.entity}`}
            </Button>
          </form>
        </Panel>
      </div>
    </div>
  );
}

const inputClass =
  "w-full rounded-md border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-100 placeholder:text-mist-600 focus:border-brand-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40";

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