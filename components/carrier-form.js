"use client";

import { bffFetch } from "@/lib/csrf-client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Panel, PanelHeader } from "@/components/ui";

const initialForm = (carrier) => ({
  legalName: carrier?.legalName || "",
  dbaName: carrier?.dbaName || "",
  dotNumber: carrier?.dotNumber || "",
  mcNumber: carrier?.mcNumber || "",
  authorityGrantDate: carrier?.authorityGrantDate ? String(carrier.authorityGrantDate).slice(0, 10) : "",
  authorityStatus: carrier?.authorityStatus || "PENDING",
  safetyRating: carrier?.safetyRating || "NONE",
  phone: carrier?.contact?.phone || "",
  email: carrier?.contact?.email || "",
  street: carrier?.contact?.address?.street || "",
  city: carrier?.contact?.address?.city || "",
  state: carrier?.contact?.address?.state || "",
  zip: carrier?.contact?.address?.zip || "",
});

function toPayload(form) {
  return {
    legalName: form.legalName.trim(),
    dbaName: form.dbaName.trim(),
    dotNumber: form.dotNumber.trim(),
    mcNumber: form.mcNumber.trim(),
    authorityGrantDate: form.authorityGrantDate,
    authorityStatus: form.authorityStatus,
    safetyRating: form.safetyRating,
    contact: {
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: {
        street: form.street.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        zip: form.zip.trim(),
      },
    },
  };
}

function errorMessage(result) {
  if (result.code === "DUPLICATE_CARRIER_IDENTIFIER") {
    return "A carrier with this DOT or MC number already exists in this company.";
  }
  if (result.code === "FORBIDDEN_CARRIER_ROLE" || result.code === "FORBIDDEN_ROLE") {
    return "Your active company role does not allow this carrier change.";
  }
  return result.error || "Carrier could not be saved.";
}

export function CarrierForm({ carrier = null, onCancel, onSaved }) {
  const [form, setForm] = useState(() => initialForm(carrier));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  const editing = Boolean(carrier?._id);

  const change = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await bffFetch(editing ? `/api/carriers/${encodeURIComponent(carrier._id)}` : "/api/carriers", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toPayload(form)),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(errorMessage(result));
      if (onSaved) {
        onSaved(result.carrier);
      } else if (editing) {
        router.refresh();
      } else {
        router.push(`/dashboard/carriers/${result.carrier._id}`);
      }
    } catch (requestError) {
      setError(requestError.message || "Carrier could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass = "w-full rounded-md border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-600 focus:border-brand-500 focus:outline-none";
  const labelClass = "mb-1 block text-[11px] font-medium uppercase text-mist-500";

  return (
    <Panel>
      <PanelHeader title={editing ? "Edit carrier" : "New carrier"} description="Company records are private to the active brokerage." />
      <form onSubmit={submit} className="space-y-5 p-4 sm:p-5">
        {error ? <p role="alert" className="rounded-md border border-fail-500/30 bg-fail-950/50 px-3 py-2.5 text-sm text-fail-300">{error}</p> : null}
        <section aria-labelledby="carrier-identity-heading">
          <h3 id="carrier-identity-heading" className="mb-3 text-xs font-semibold uppercase text-mist-300">Company information</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><label htmlFor="legalName" className={labelClass}>Legal company name *</label><input id="legalName" name="legalName" required maxLength={200} value={form.legalName} onChange={change("legalName")} className={inputClass} /></div>
            <div><label htmlFor="dbaName" className={labelClass}>DBA name</label><input id="dbaName" name="dbaName" maxLength={200} value={form.dbaName} onChange={change("dbaName")} className={inputClass} /></div>
            <div><label htmlFor="dotNumber" className={labelClass}>DOT number *</label><input id="dotNumber" name="dotNumber" required maxLength={32} value={form.dotNumber} onChange={change("dotNumber")} className={inputClass} /></div>
            <div><label htmlFor="mcNumber" className={labelClass}>MC number *</label><input id="mcNumber" name="mcNumber" required maxLength={32} value={form.mcNumber} onChange={change("mcNumber")} className={inputClass} /></div>
          </div>
        </section>
        <section aria-labelledby="carrier-authority-heading">
          <h3 id="carrier-authority-heading" className="mb-3 text-xs font-semibold uppercase text-mist-300">Operating authority</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div><label htmlFor="authorityGrantDate" className={labelClass}>Grant date *</label><input id="authorityGrantDate" name="authorityGrantDate" type="date" required value={form.authorityGrantDate} onChange={change("authorityGrantDate")} className={inputClass} /></div>
            <div><label htmlFor="authorityStatus" className={labelClass}>Authority status</label><select id="authorityStatus" name="authorityStatus" value={form.authorityStatus} onChange={change("authorityStatus")} className={inputClass}><option value="ACTIVE">Active</option><option value="PENDING">Pending</option><option value="INACTIVE">Inactive</option><option value="REVOKED">Revoked</option></select></div>
            <div><label htmlFor="safetyRating" className={labelClass}>Safety rating</label><select id="safetyRating" name="safetyRating" value={form.safetyRating} onChange={change("safetyRating")} className={inputClass}><option value="NONE">None</option><option value="SATISFACTORY">Satisfactory</option><option value="CONDITIONAL">Conditional</option><option value="UNSATISFACTORY">Unsatisfactory</option></select></div>
          </div>
        </section>
        <section aria-labelledby="carrier-contact-heading">
          <h3 id="carrier-contact-heading" className="mb-3 text-xs font-semibold uppercase text-mist-300">Contact and address</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div><label htmlFor="phone" className={labelClass}>Phone</label><input id="phone" name="phone" type="tel" maxLength={50} value={form.phone} onChange={change("phone")} className={inputClass} /></div>
            <div><label htmlFor="email" className={labelClass}>Email</label><input id="email" name="email" type="email" maxLength={254} value={form.email} onChange={change("email")} className={inputClass} /></div>
            <div className="sm:col-span-2"><label htmlFor="street" className={labelClass}>Street</label><input id="street" name="street" maxLength={200} value={form.street} onChange={change("street")} className={inputClass} /></div>
            <div><label htmlFor="city" className={labelClass}>City</label><input id="city" name="city" maxLength={100} value={form.city} onChange={change("city")} className={inputClass} /></div>
            <div className="grid grid-cols-2 gap-3"><div><label htmlFor="state" className={labelClass}>State</label><input id="state" name="state" maxLength={2} value={form.state} onChange={change("state")} className={inputClass} /></div><div><label htmlFor="zip" className={labelClass}>ZIP</label><input id="zip" name="zip" maxLength={20} value={form.zip} onChange={change("zip")} className={inputClass} /></div></div>
          </div>
        </section>
        <div className="flex flex-wrap justify-end gap-2 border-t border-ink-700 pt-4">
          {onCancel ? <button type="button" onClick={onCancel} disabled={saving} className="rounded-md border border-ink-700 px-3 py-2 text-sm text-mist-300">Cancel</button> : null}
          <button type="submit" disabled={saving} className="rounded-md bg-brand-500 px-4 py-2 text-sm font-semibold text-ink-950 disabled:opacity-50">{saving ? "Saving..." : editing ? "Save changes" : "Create carrier"}</button>
        </div>
      </form>
    </Panel>
  );
}
