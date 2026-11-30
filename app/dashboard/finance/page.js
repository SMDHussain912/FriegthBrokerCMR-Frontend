"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Button, Panel, PanelHeader } from "@/components/ui";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { MetricCard } from "@/components/dashboard-metric";
import { FinanceAnalyticsPanel } from "@/components/finance-analytics-panel";
import {
  applyCreditNote,
  createCreditNote,
  createExpense,
  createInvoice,
  createPayable,
  listCarriers,
  listCreditNotes,
  listCrm,
  listExpenses,
  listInvoices,
  listPayables,
  recordExpensePayment,
  recordInvoicePayment,
  recordPayablePayment,
  voidInvoice,
  voidPayable,
} from "@/lib/data";
import { formatCurrency, formatDate } from "@/lib/format";

const TABS = [
  { key: "invoices", label: "Invoices (AR)" },
  { key: "payables", label: "Payables (AP)" },
  { key: "expenses", label: "Expenses" },
  { key: "credit-notes", label: "Credit notes" },
];

const EXPENSE_CATEGORIES = ["fuel", "tolls", "detention", "accessorial", "maintenance", "insurance", "permits", "other"];

export default function FinancePage() {
  const [tab, setTab] = useState("invoices");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [invoices, setInvoices] = useState([]);
  const [payables, setPayables] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [creditNotes, setCreditNotes] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [carriers, setCarriers] = useState([]);

  const [statusFilter, setStatusFilter] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 15;

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    partyId: "",
    originalInvoice: "",
    category: "fuel",
    description: "",
    quantity: "1",
    unitPrice: "",
    dueDate: "",
    reason: "",
    notes: "",
  });

  const [paymentModal, setPaymentModal] = useState(null); // { kind, item }
  const [paymentAmount, setPaymentAmount] = useState("");
  const [confirmVoid, setConfirmVoid] = useState(null); // { kind, item }
  const [applyModal, setApplyModal] = useState(null); // credit note item
  const [applyInvoiceId, setApplyInvoiceId] = useState("");
  const [applyAmount, setApplyAmount] = useState("");

  const fetchAllPayload = useCallback(async () => {
    const [invRes, payRes, expRes, cnRes, custRes, carList] = await Promise.all([
      listInvoices({ limit: 100 }),
      listPayables({ limit: 100 }),
      listExpenses({ limit: 100 }),
      listCreditNotes({ limit: 100 }),
      listCrm("customers").catch(() => ({ customers: [] })),
      listCarriers().catch(() => []),
    ]);
    return { invRes, payRes, expRes, cnRes, custRes, carList };
  }, []);

  const applyAllPayload = useCallback(({ invRes, payRes, expRes, cnRes, custRes, carList }) => {
    setInvoices(invRes.invoices || []);
    setPayables(payRes.payables || []);
    setExpenses(expRes.expenses || []);
    setCreditNotes(cnRes.creditNotes || []);
    setCustomers(custRes.customers || []);
    setCarriers(Array.isArray(carList) ? carList : []);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      applyAllPayload(await fetchAllPayload());
    } catch (err) {
      setError(err?.message || "Could not load financial data.");
    } finally {
      setLoading(false);
    }
  }, [fetchAllPayload, applyAllPayload]);

  useEffect(() => {
    let active = true;
    fetchAllPayload()
      .then((payload) => { if (active) applyAllPayload(payload); })
      .catch((err) => { if (active) setError(err?.message || "Could not load financial data."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchAllPayload, applyAllPayload]);

  const summary = useMemo(() => {
    const activeInv = invoices.filter((i) => i.status !== "void");
    const activePay = payables.filter((p) => p.status !== "void");
    const activeExp = expenses.filter((e) => e.status !== "void");
    const totalAr = activeInv.reduce((s, i) => s + Number(i.amount || 0), 0);
    const outstandingAr = activeInv.reduce((s, i) => s + Math.max(0, Number(i.amount || 0) - Number(i.paidAmount || 0)), 0);
    const totalAp = activePay.reduce((s, p) => s + Number(p.amount || 0), 0);
    const totalExp = activeExp.reduce((s, e) => s + Number(e.amount || 0), 0);
    return { totalAr, outstandingAr, totalAp, totalExp, netMargin: totalAr - totalAp - totalExp };
  }, [invoices, payables, expenses]);

  const currentRecords = useMemo(() => {
    const source = tab === "invoices" ? invoices : tab === "payables" ? payables : tab === "expenses" ? expenses : creditNotes;
    const q = searchTerm.trim().toLowerCase();
    return source.filter((item) => {
      if (statusFilter && item.status !== statusFilter) return false;
      if (!q) return true;
      const num = item.invoiceNumber || item.payableNumber || item.expenseNumber || item.creditNoteNumber || "";
      const party = item.customer?.name || item.carrier?.legalName || item.carrierId?.legalName || "";
      return num.toLowerCase().includes(q) || party.toLowerCase().includes(q) || (item.notes || "").toLowerCase().includes(q);
    });
  }, [tab, invoices, payables, expenses, creditNotes, statusFilter, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(currentRecords.length / PAGE_SIZE));
  const pagedRecords = currentRecords.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  async function handleCreateSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    const unitPriceInt = Math.round(Number(createForm.unitPrice));
    const quantityNum = Number(createForm.quantity || 1);
    if (!createForm.partyId) {
      setError(`Please select a ${tab === "invoices" || tab === "credit-notes" ? "customer" : "carrier"}.`);
      return;
    }
    if (!createForm.description.trim() || !Number.isFinite(unitPriceInt) || unitPriceInt <= 0 || !Number.isFinite(quantityNum) || quantityNum <= 0) {
      setError("Valid line item description, positive quantity, and positive integer amount are required.");
      return;
    }
    setBusy(true);
    try {
      const lineItem = {
        description: createForm.description.trim(),
        quantity: quantityNum,
        unitPrice: unitPriceInt,
        ...(tab === "expenses" ? { category: createForm.category } : {}),
      };
      if (tab === "invoices") {
        await createInvoice({ customer: createForm.partyId, dueDate: createForm.dueDate || undefined, notes: createForm.notes || undefined, lineItems: [lineItem] });
        setNotice("Invoice created.");
      } else if (tab === "payables") {
        await createPayable({ carrier: createForm.partyId, dueDate: createForm.dueDate || undefined, notes: createForm.notes || undefined, lineItems: [lineItem] });
        setNotice("Carrier payable created.");
      } else if (tab === "expenses") {
        await createExpense({ carrierId: createForm.partyId, category: createForm.category, dueDate: createForm.dueDate || undefined, notes: createForm.notes || undefined, lineItems: [lineItem] });
        setNotice("Expense recorded.");
      } else {
        await createCreditNote({
          customer: createForm.partyId,
          originalInvoice: createForm.originalInvoice || undefined,
          reason: createForm.reason || createForm.description.trim(),
          notes: createForm.notes || undefined,
          lineItems: [lineItem],
        });
        setNotice("Credit note created.");
      }
      setShowCreate(false);
      setCreateForm({ partyId: "", originalInvoice: "", category: "fuel", description: "", quantity: "1", unitPrice: "", dueDate: "", reason: "", notes: "" });
      await loadAll();
    } catch (err) {
      setError(err?.message || "Could not create financial record.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePaymentSubmit(event) {
    event.preventDefault();
    if (!paymentModal) return;
    const amount = Math.round(Number(paymentAmount));
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Payment amount must be a positive integer.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (paymentModal.kind === "invoices") await recordInvoicePayment(paymentModal.item._id, { amount });
      else if (paymentModal.kind === "payables") await recordPayablePayment(paymentModal.item._id, { amount });
      else await recordExpensePayment(paymentModal.item._id, { amount });
      setNotice("Payment recorded.");
      setPaymentModal(null);
      setPaymentAmount("");
      await loadAll();
    } catch (err) {
      setError(err?.message || "Payment failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVoidConfirm() {
    if (!confirmVoid) return;
    setBusy(true);
    setError("");
    try {
      if (confirmVoid.kind === "invoices") await voidInvoice(confirmVoid.item._id);
      else await voidPayable(confirmVoid.item._id);
      setNotice("Record voided.");
      setConfirmVoid(null);
      await loadAll();
    } catch (err) {
      setError(err?.message || "Void failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleApplyCredit(event) {
    event.preventDefault();
    if (!applyModal) return;
    const amount = Math.round(Number(applyAmount));
    if (!applyInvoiceId || !Number.isFinite(amount) || amount <= 0) {
      setError("Select an invoice and positive amount to apply.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await applyCreditNote(applyModal._id, { invoiceId: applyInvoiceId, amount });
      setNotice("Credit note applied to invoice.");
      setApplyModal(null);
      setApplyInvoiceId("");
      setApplyAmount("");
      await loadAll();
    } catch (err) {
      setError(err?.message || "Could not apply credit note.");
    } finally {
      setBusy(false);
    }
  }

  const needsCustomer = tab === "invoices" || tab === "credit-notes";

  return (
    <div className="space-y-6">
      <PanelHeader
        title="Finance & accounting"
        description="Manage customer invoices, carrier payables, operational expenses, credit notes, and CSV exports."
        action={
          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/financial/export?entityType=${encodeURIComponent(tab)}`}
              className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-1.5 text-xs font-medium text-mist-200 hover:bg-ink-700"
            >
              Export CSV
            </a>
            <Button size="sm" onClick={() => setShowCreate((v) => !v)}>
              {showCreate ? "Close form" : "New entry"}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Total AR invoiced" value={formatCurrency(summary.totalAr)} accent="brand" />
        <MetricCard label="Outstanding AR" value={formatCurrency(summary.outstandingAr)} accent="warn" />
        <MetricCard label="Total AP + expenses" value={formatCurrency(summary.totalAp + summary.totalExp)} />
        <MetricCard label="Net operating margin" value={formatCurrency(summary.netMargin)} accent={summary.netMargin >= 0 ? "pass" : "fail"} />
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <div role="tablist" aria-label="Finance ledger sections" className="flex flex-wrap gap-2 border-b border-ink-700 pb-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={tab === t.key}
            onClick={() => { setTab(t.key); setPage(1); setStatusFilter(""); setShowCreate(false); }}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === t.key ? "bg-brand-500/15 text-brand-300 ring-1 ring-inset ring-brand-500/30" : "text-mist-400 hover:bg-ink-850 hover:text-mist-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {showCreate ? (
        <Panel>
          <PanelHeader title={`Create ${TABS.find((t) => t.key === tab)?.label}`} description="Amounts are saved as whole ledger units matching the backend financial model." />
          <form onSubmit={handleCreateSubmit} className="grid grid-cols-1 gap-4 p-5 md:grid-cols-3">
            <label className="text-xs text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">{needsCustomer ? "Customer" : "Carrier"}</span>
              <select
                required
                value={createForm.partyId}
                onChange={(e) => setCreateForm((f) => ({ ...f, partyId: e.target.value }))}
                className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100"
              >
                <option value="">Select {needsCustomer ? "customer" : "carrier"}…</option>
                {(needsCustomer ? customers : carriers).map((p) => (
                  <option key={p._id} value={p._id}>{p.name || p.legalName}</option>
                ))}
              </select>
            </label>
            {tab === "expenses" ? (
              <label className="text-xs text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Category</span>
                <select
                  value={createForm.category}
                  onChange={(e) => setCreateForm((f) => ({ ...f, category: e.target.value }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100"
                >
                  {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            ) : tab === "credit-notes" ? (
              <label className="text-xs text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Original invoice (optional)</span>
                <select
                  value={createForm.originalInvoice}
                  onChange={(e) => setCreateForm((f) => ({ ...f, originalInvoice: e.target.value }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100"
                >
                  <option value="">None</option>
                  {invoices.map((inv) => <option key={inv._id} value={inv._id}>{inv.invoiceNumber}</option>)}
                </select>
              </label>
            ) : (
              <label className="text-xs text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Due date</span>
                <input
                  type="date"
                  value={createForm.dueDate}
                  onChange={(e) => setCreateForm((f) => ({ ...f, dueDate: e.target.value }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100"
                />
              </label>
            )}
            <label className="text-xs text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Line item description</span>
              <input
                required
                value={createForm.description}
                onChange={(e) => setCreateForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="e.g. Linehaul CHI-DAL"
                className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100"
              />
            </label>
            <label className="text-xs text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Quantity</span>
              <input
                type="number"
                min="1"
                required
                value={createForm.quantity}
                onChange={(e) => setCreateForm((f) => ({ ...f, quantity: e.target.value }))}
                className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100"
              />
            </label>
            <label className="text-xs text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Unit price</span>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={createForm.unitPrice}
                onChange={(e) => setCreateForm((f) => ({ ...f, unitPrice: e.target.value }))}
                placeholder="2500"
                className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100"
              />
            </label>
            <label className="text-xs text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Notes</span>
              <input
                value={createForm.notes}
                onChange={(e) => setCreateForm((f) => ({ ...f, notes: e.target.value }))}
                className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100"
              />
            </label>
            <div className="md:col-span-3 flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={busy}>{busy ? "Saving…" : "Save entry"}</Button>
            </div>
          </form>
        </Panel>
      ) : null}

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-700 px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              aria-label="Search financial records"
              placeholder="Search number or party…"
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
              className="rounded-lg border border-ink-700 bg-ink-950 px-3 py-1.5 text-xs text-mist-100"
            />
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              className="rounded-lg border border-ink-700 bg-ink-950 px-3 py-1.5 text-xs text-mist-100"
            >
              <option value="">All statuses</option>
              <option value="draft">Draft</option>
              <option value="sent">Sent</option>
              <option value="approved">Approved</option>
              <option value="partial">Partial</option>
              <option value="paid">Paid</option>
              <option value="applied">Applied</option>
              <option value="void">Void</option>
            </select>
          </div>
          <span className="text-xs text-mist-500">{currentRecords.length} record{currentRecords.length === 1 ? "" : "s"}</span>
        </div>

        {loading ? (
          <LoadingState label="Loading ledger…" />
        ) : error && currentRecords.length === 0 ? (
          <ErrorState title="Unable to load ledger" description={error} />
        ) : pagedRecords.length === 0 ? (
          <EmptyState title="No financial records found" description="Create a new entry or adjust your filters." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-ink-700 bg-ink-850 text-left text-[10px] uppercase tracking-wider text-mist-500">
                  <th className="px-4 py-2.5">Number</th>
                  <th className="px-4 py-2.5">Party</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5 text-right">Paid / Applied</th>
                  <th className="px-4 py-2.5">Due date</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800">
                {pagedRecords.map((item) => {
                  const number = item.invoiceNumber || item.payableNumber || item.expenseNumber || item.creditNoteNumber;
                  const party = item.customer?.name || item.carrier?.legalName || item.carrierId?.legalName || "—";
                  const settled = tab === "credit-notes" ? Number(item.appliedAmount || 0) : Number(item.paidAmount || 0);
                  const balance = Math.max(0, Number(item.amount || 0) - settled);
                  return (
                    <tr key={item._id} className="hover:bg-ink-800/30">
                      <td className="px-4 py-3 font-mono text-mist-100">{number}</td>
                      <td className="px-4 py-3 text-mist-300">{party}</td>
                      <td className="px-4 py-3 uppercase text-[11px] text-mist-300">{item.status}</td>
                      <td className="px-4 py-3 text-right font-mono text-mist-100">{formatCurrency(item.amount)}</td>
                      <td className="px-4 py-3 text-right font-mono text-mist-300">{formatCurrency(settled)}</td>
                      <td className="px-4 py-3 text-mist-400">{formatDate(item.dueDate)}</td>
                      <td className="px-4 py-3 text-right space-x-2">
                        {tab !== "credit-notes" && item.status !== "void" && item.status !== "paid" && balance > 0 ? (
                          <button
                            type="button"
                            onClick={() => { setPaymentModal({ kind: tab, item }); setPaymentAmount(String(balance)); }}
                            className="rounded border border-brand-500/40 px-2 py-1 text-[11px] text-brand-300 hover:bg-brand-500/10"
                          >
                            Record payment
                          </button>
                        ) : null}
                        {tab === "credit-notes" && item.status !== "void" && item.status !== "applied" && balance > 0 ? (
                          <button
                            type="button"
                            onClick={() => { setApplyModal(item); setApplyAmount(String(balance)); }}
                            className="rounded border border-brand-500/40 px-2 py-1 text-[11px] text-brand-300 hover:bg-brand-500/10"
                          >
                            Apply
                          </button>
                        ) : null}
                        {(tab === "invoices" || tab === "payables") && item.status !== "void" && item.status !== "paid" ? (
                          <button
                            type="button"
                            onClick={() => setConfirmVoid({ kind: tab, item })}
                            className="rounded border border-fail-500/40 px-2 py-1 text-[11px] text-fail-300 hover:bg-fail-950/40"
                          >
                            Void
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-ink-800 px-4 py-3 text-xs text-mist-400">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <span>Page {page} of {totalPages}</span>
            <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        ) : null}
      </Panel>

      <FinanceAnalyticsPanel />

      {paymentModal ? (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form onSubmit={handlePaymentSubmit} className="w-full max-w-md rounded-lg border border-ink-600 bg-ink-900 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-mist-50">Record payment — {paymentModal.item.invoiceNumber || paymentModal.item.payableNumber || paymentModal.item.expenseNumber}</h2>
            <label className="block text-xs text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Payment amount</span>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                className="w-full rounded-lg border border-ink-600 bg-ink-950 px-3 py-2 text-xs text-mist-100"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setPaymentModal(null)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={busy}>{busy ? "Recording…" : "Confirm payment"}</Button>
            </div>
          </form>
        </div>
      ) : null}

      {confirmVoid ? (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-lg border border-ink-600 bg-ink-900 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-mist-50">Void {confirmVoid.item.invoiceNumber || confirmVoid.item.payableNumber}?</h2>
            <p className="text-xs text-mist-400">Voided financial entries are preserved in the immutable audit trail and excluded from open balances.</p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setConfirmVoid(null)}>Cancel</Button>
              <Button type="button" variant="danger" size="sm" disabled={busy} onClick={handleVoidConfirm}>{busy ? "Voiding…" : "Confirm void"}</Button>
            </div>
          </div>
        </div>
      ) : null}

      {applyModal ? (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form onSubmit={handleApplyCredit} className="w-full max-w-md rounded-lg border border-ink-600 bg-ink-900 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-mist-50">Apply credit note {applyModal.creditNoteNumber}</h2>
            <label className="block text-xs text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Target invoice</span>
              <select required value={applyInvoiceId} onChange={(e) => setApplyInvoiceId(e.target.value)} className="w-full rounded-lg border border-ink-600 bg-ink-950 px-3 py-2 text-xs text-mist-100">
                <option value="">Select invoice…</option>
                {invoices.filter((i) => i.status !== "void" && i.status !== "paid").map((inv) => (
                  <option key={inv._id} value={inv._id}>{inv.invoiceNumber} ({formatCurrency(inv.amount - (inv.paidAmount || 0))} due)</option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Amount to apply</span>
              <input type="number" min="1" step="1" required value={applyAmount} onChange={(e) => setApplyAmount(e.target.value)} className="w-full rounded-lg border border-ink-600 bg-ink-950 px-3 py-2 text-xs text-mist-100" />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setApplyModal(null)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={busy}>{busy ? "Applying…" : "Apply credit"}</Button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
