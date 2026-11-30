"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Panel, PanelHeader, StatusBadge, LoadStatusBadge, Chip } from "@/components/ui";
import { LoadingState, EmptyState } from "@/components/states";
import { formatCurrency, formatDate, formatRoute } from "@/lib/format";

export default function CarrierPortalPage() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [profileData, setProfileData] = useState(null);
  const [tenders, setTenders] = useState([]);
  const [loads, setLoads] = useState([]);
  const [payables, setPayables] = useState([]);
  const [tab, setTab] = useState("profile");

  const [regForm, setRegForm] = useState({ legalName: "", dotNumber: "", mcNumber: "", einLast4: "", taxClassification: "LLC", phone: "", email: "" });
  const [docForm, setDocForm] = useState({ documentType: "CERTIFICATE_OF_INSURANCE", expirationDate: "", policyNumber: "", file: null });
  const [compForm, setCompForm] = useState({ questionKey: "SAFETY_AUDIT", response: "" });
  const [podForm, setPodForm] = useState({ loadId: "", signedBy: "", documentUri: "" });

  const fetchAll = useCallback(async () => {
    const profRes = await fetch("/api/carrier-portal/profile", { cache: "no-store" });
    if (profRes.status === 404) {
      return { profile: null, tenders: [], loads: [], payables: [] };
    }
    if (!profRes.ok) {
      const errBody = await profRes.json().catch(() => ({}));
      throw new Error(errBody.error || "Could not load carrier portal profile.");
    }
    const profJson = await profRes.json();
    const [tendRes, loadRes, payRes] = await Promise.all([
      fetch("/api/carrier-portal/tenders", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ tenders: [] })),
      fetch("/api/carrier-portal/loads", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ loads: [] })),
      fetch("/api/carrier-portal/payables", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ payables: [] })),
    ]);
    return { profile: profJson, tenders: tendRes.tenders || [], loads: loadRes.loads || [], payables: payRes.payables || [] };
  }, []);

  const applyPayload = useCallback((data) => {
    setProfileData(data.profile);
    setTenders(data.tenders);
    setLoads(data.loads);
    setPayables(data.payables);
  }, []);

  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      applyPayload(await fetchAll());
    } catch (err) {
      setError(err?.message || "Refresh failed.");
    } finally {
      setBusy(false);
    }
  }, [fetchAll, applyPayload]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((d) => { if (active) applyPayload(d); })
      .catch((err) => { if (active) setError(err?.message || "Could not load carrier portal."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchAll, applyPayload]);

  async function handleRegister(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/carrier-portal/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          legalName: regForm.legalName,
          dotNumber: regForm.dotNumber,
          mcNumber: regForm.mcNumber,
          contact: { phone: regForm.phone, email: regForm.email },
          taxInfo: { einLast4: regForm.einLast4, taxClassification: regForm.taxClassification },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Onboarding failed.");
      setNotice("Carrier profile registered. Upload COI and W-9 documents to complete onboarding.");
      await refresh();
    } catch (err) {
      setError(err?.message || "Registration failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadDoc(e) {
    e.preventDefault();
    if (!docForm.file) {
      setError("Select a document file to upload.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const fd = new FormData();
      fd.append("file", docForm.file);
      fd.append("documentType", docForm.documentType);
      if (docForm.expirationDate) fd.append("expirationDate", docForm.expirationDate);
      if (docForm.policyNumber) fd.append("policyNumber", docForm.policyNumber);
      const res = await fetch("/api/carrier-portal/documents", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Document upload failed.");
      setNotice("Document submitted for broker/compliance review.");
      setDocForm({ documentType: "CERTIFICATE_OF_INSURANCE", expirationDate: "", policyNumber: "", file: null });
      await refresh();
    } catch (err) {
      setError(err?.message || "Document upload failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleComplianceResponse(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/carrier-portal/compliance-responses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(compForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to submit compliance response.");
      setNotice("Compliance response recorded.");
      setCompForm({ questionKey: "SAFETY_AUDIT", response: "" });
      await refresh();
    } catch (err) {
      setError(err?.message || "Submission failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleTenderAction(tenderId, action, payload) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/carrier-portal/tenders/${encodeURIComponent(tenderId)}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload || {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Tender ${action} failed.`);
      setNotice(`Tender ${action} completed.`);
      await refresh();
    } catch (err) {
      setError(err?.message || "Tender action failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePodSubmit(e) {
    e.preventDefault();
    if (!podForm.loadId || !podForm.signedBy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/carrier-portal/loads/${encodeURIComponent(podForm.loadId)}/pod`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signedBy: podForm.signedBy, documentUri: podForm.documentUri || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "POD submission failed.");
      setNotice("Proof of delivery submitted.");
      setPodForm({ loadId: "", signedBy: "", documentUri: "" });
      await refresh();
    } catch (err) {
      setError(err?.message || "POD submission failed.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState label="Loading carrier portal…" />;

  return (
    <div className="space-y-6">
      <PanelHeader
        title="Carrier self-service portal"
        description="Manage carrier onboarding, insurance & W-9 tax filings, compliance responses, tenders, shipments, and settlements."
        action={profileData?.carrier ? <StatusBadge status={profileData.carrier.overallStatus} /> : null}
      />
      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      {!profileData ? (
        <Panel>
          <PanelHeader title="Complete carrier registration" description="Onboard your carrier authority and tax profile directly under this organization." />
          <form onSubmit={handleRegister} className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 text-xs">
            <input required placeholder="Legal company name" value={regForm.legalName} onChange={(e) => setRegForm((f) => ({ ...f, legalName: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
            <input required placeholder="USDOT number" value={regForm.dotNumber} onChange={(e) => setRegForm((f) => ({ ...f, dotNumber: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
            <input required placeholder="MC / MX number" value={regForm.mcNumber} onChange={(e) => setRegForm((f) => ({ ...f, mcNumber: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
            <input placeholder="Dispatch email" value={regForm.email} onChange={(e) => setRegForm((f) => ({ ...f, email: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
            <input placeholder="Phone" value={regForm.phone} onChange={(e) => setRegForm((f) => ({ ...f, phone: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
            <input maxLength={4} placeholder="EIN last 4 digits (W-9)" value={regForm.einLast4} onChange={(e) => setRegForm((f) => ({ ...f, einLast4: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" size="sm" disabled={busy}>{busy ? "Registering…" : "Register carrier profile"}</Button>
            </div>
          </form>
        </Panel>
      ) : (
        <>
          {(profileData.expiryAlerts || []).length > 0 ? (
            <Alert tone="error">
              {profileData.expiryAlerts.length} document or insurance policy expiry alert(s) active. Upload replacements below.
            </Alert>
          ) : null}

          <div className="flex flex-wrap gap-2 border-b border-ink-700 pb-2">
            {[
              { id: "profile", label: "Profile & Compliance" },
              { id: "documents", label: `Documents (${profileData.documents?.length || 0})` },
              { id: "tenders", label: `Tenders (${tenders.length})` },
              { id: "loads", label: `Shipments (${loads.length})` },
              { id: "payables", label: `Payables (${payables.length})` },
            ].map((t) => (
              <Button key={t.id} size="sm" variant={tab === t.id ? "primary" : "secondary"} onClick={() => setTab(t.id)}>{t.label}</Button>
            ))}
          </div>

          {tab === "profile" ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Panel>
                <PanelHeader title={profileData.carrier.legalName} description={`DOT ${profileData.carrier.dotNumber} · MC ${profileData.carrier.mcNumber}`} />
                <div className="space-y-2 p-5 text-xs text-mist-300">
                  <p>Authority status: <strong className="text-mist-100">{profileData.carrier.authorityStatus}</strong></p>
                  <p>W-9 tax status: <strong className="text-mist-100">{profileData.carrier.taxInfo?.w9Status || "NOT_SUBMITTED"}</strong></p>
                  <p>Equipment units: <strong className="text-mist-100">{profileData.carrier.equipment?.length || 0}</strong></p>
                </div>
              </Panel>
              <Panel>
                <PanelHeader title="Respond to compliance request" description="Submit supporting explanations for compliance review." />
                <form onSubmit={handleComplianceResponse} className="space-y-3 p-5 text-xs">
                  <input required placeholder="Topic / question key" value={compForm.questionKey} onChange={(e) => setCompForm((f) => ({ ...f, questionKey: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
                  <textarea required rows={3} placeholder="Compliance response details…" value={compForm.response} onChange={(e) => setCompForm((f) => ({ ...f, response: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
                  <Button type="submit" size="sm" disabled={busy}>Submit compliance response</Button>
                </form>
              </Panel>
            </div>
          ) : null}

          {tab === "documents" ? (
            <Panel>
              <PanelHeader title="Insurance, W-9 & compliance documents" description="Upload new or replacement filings cleanly." />
              <form onSubmit={handleUploadDoc} className="grid grid-cols-1 gap-3 border-b border-ink-700 p-5 sm:grid-cols-4 text-xs">
                <select value={docForm.documentType} onChange={(e) => setDocForm((f) => ({ ...f, documentType: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100">
                  <option value="CERTIFICATE_OF_INSURANCE">Certificate of Insurance</option>
                  <option value="AUTO_LIABILITY">Auto Liability</option>
                  <option value="CARGO_INSURANCE">Cargo Insurance</option>
                  <option value="W9">IRS W-9 Tax Form</option>
                  <option value="OPERATING_AUTHORITY">Operating Authority</option>
                </select>
                <input type="date" value={docForm.expirationDate} onChange={(e) => setDocForm((f) => ({ ...f, expirationDate: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
                <input type="file" onChange={(e) => setDocForm((f) => ({ ...f, file: e.target.files?.[0] || null }))} className="text-mist-300" />
                <Button type="submit" size="sm" disabled={busy}>Upload document</Button>
              </form>
              {(profileData.documents || []).length === 0 ? (
                <EmptyState title="No documents uploaded" description="Upload your COI and W-9 to expedite broker approval." />
              ) : (
                <ul className="divide-y divide-ink-800 text-xs">
                  {profileData.documents.map((d) => (
                    <li key={d._id} className="flex items-center justify-between px-5 py-3">
                      <span>{d.documentType} · {d.originalFilename}</span>
                      <Chip tone={d.verificationStatus === "VERIFIED" ? "pass" : "warn"}>{d.verificationStatus}</Chip>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          ) : null}

          {tab === "tenders" ? (
            <Panel>
              <PanelHeader title="Load tenders" description="Accept, reject, or counter offered rates." />
              {tenders.length === 0 ? (
                <EmptyState title="No tenders received" description="Assigned tenders from brokers appear here." />
              ) : (
                <ul className="divide-y divide-ink-800 text-xs">
                  {tenders.map((t) => (
                    <li key={t._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                      <div>
                        <span className="font-mono text-mist-100">{t.tenderNumber}</span> · {t.loadNumber} · {formatCurrency(t.offeredRate)} ({t.status})
                      </div>
                      {["SENT", "VIEWED"].includes(t.status) ? (
                        <div className="flex gap-2">
                          <Button size="sm" disabled={busy} onClick={() => handleTenderAction(t._id, "accept")}>Accept</Button>
                          <Button size="sm" variant="danger" disabled={busy} onClick={() => handleTenderAction(t._id, "reject", { reason: "Declined via portal" })}>Reject</Button>
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          ) : null}

          {tab === "loads" ? (
            <Panel>
              <PanelHeader title="Active shipments & POD submission" description="Update transit milestones or submit Proof of Delivery." />
              {loads.length === 0 ? (
                <EmptyState title="No active shipments" description="Accepted tenders transition into active shipments." />
              ) : (
                <ul className="divide-y divide-ink-800 text-xs">
                  {loads.map((l) => (
                    <li key={l._id} className="space-y-2 px-5 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-mist-100">{l.loadNumber}</span> · {formatRoute(l.origin, l.destination)}
                        </div>
                        <LoadStatusBadge status={l.status} size="sm" />
                      </div>
                      {["ASSIGNED", "DISPATCHED", "PICKED_UP", "IN_TRANSIT"].includes(l.status) ? (
                        <div className="flex flex-wrap gap-2">
                          {l.status === "ASSIGNED" ? <Button size="sm" variant="secondary" disabled={busy} onClick={() => fetch(`/api/carrier-portal/loads/${l._id}/status`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "PICKED_UP" }) }).then(refresh)}>Mark Picked Up</Button> : null}
                          {l.status === "PICKED_UP" ? <Button size="sm" variant="secondary" disabled={busy} onClick={() => fetch(`/api/carrier-portal/loads/${l._id}/status`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "DELIVERED" }) }).then(refresh)}>Mark Delivered</Button> : null}
                          <Button size="sm" onClick={() => setPodForm((f) => ({ ...f, loadId: l._id }))}>Submit POD</Button>
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              {podForm.loadId ? (
                <form onSubmit={handlePodSubmit} className="grid grid-cols-1 gap-3 border-t border-ink-700 p-5 sm:grid-cols-3 text-xs">
                  <input required placeholder="Signed by" value={podForm.signedBy} onChange={(e) => setPodForm((f) => ({ ...f, signedBy: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
                  <input placeholder="Document URI" value={podForm.documentUri} onChange={(e) => setPodForm((f) => ({ ...f, documentUri: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
                  <Button type="submit" size="sm" disabled={busy}>Confirm POD</Button>
                </form>
              ) : null}
            </Panel>
          ) : null}

          {tab === "payables" ? (
            <Panel>
              <PanelHeader title="Carrier settlements & payables" description="Read-only visibility into carrier payouts and settlement dates." />
              {payables.length === 0 ? (
                <EmptyState title="No settlements yet" description="Payables are generated automatically upon verified POD submission." />
              ) : (
                <ul className="divide-y divide-ink-800 text-xs">
                  {payables.map((p) => (
                    <li key={p._id} className="flex items-center justify-between px-5 py-3">
                      <span><strong className="font-mono text-mist-100">{p.payableNumber}</strong> · {p.status} · Due {formatDate(p.dueDate)}</span>
                      <span className="font-mono text-mist-100">{formatCurrency(p.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          ) : null}
        </>
      )}
    </div>
  );
}
