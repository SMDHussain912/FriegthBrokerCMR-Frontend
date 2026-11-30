"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Panel, PanelHeader } from "@/components/ui";
import { createLoadFromTemplate, createLoadTemplate, deleteLoadTemplate, listLoadTemplates } from "@/lib/data";
import { formatEquipment, formatRoute } from "@/lib/format";

export function LoadTemplatesPanel() {
  const router = useRouter();
  const [templates, setTemplates] = useState([]);
  const [openCreate, setOpenCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({
    name: "",
    shipperName: "",
    originCity: "",
    originState: "",
    destinationCity: "",
    destinationState: "",
    commodity: "General Freight",
    equipmentType: "DRY_VAN",
    declaredCargoValue: "100000",
    customerRate: "2800",
  });

  const loadTemplates = useCallback(async () => {
    try {
      const res = await listLoadTemplates();
      setTemplates(res.templates || []);
    } catch {
      // Optional panel when user has no active company context
    }
  }, []);

  useEffect(() => {
    let active = true;
    listLoadTemplates()
      .then((res) => { if (active) setTemplates(res.templates || []); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await createLoadTemplate({
        name: form.name.trim(),
        shipperName: form.shipperName.trim(),
        origin: { city: form.originCity.trim(), state: form.originState.trim().toUpperCase() },
        destination: { city: form.destinationCity.trim(), state: form.destinationState.trim().toUpperCase() },
        commodity: form.commodity.trim(),
        equipmentType: form.equipmentType,
        declaredCargoValue: Number(form.declaredCargoValue),
        customerRate: Number(form.customerRate),
      });
      setOpenCreate(false);
      setForm({ name: "", shipperName: "", originCity: "", originState: "", destinationCity: "", destinationState: "", commodity: "General Freight", equipmentType: "DRY_VAN", declaredCargoValue: "100000", customerRate: "2800" });
      setNotice("Load template saved.");
      await loadTemplates();
    } catch (err) {
      setError(err?.message || "Could not create template.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSpawn(templateId) {
    setBusy(true);
    setError("");
    try {
      const res = await createLoadFromTemplate(templateId, {});
      setNotice(`Created load ${res.load?.loadNumber || ""} from template.`);
      router.refresh();
    } catch (err) {
      setError(err?.message || "Could not spawn load.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(templateId) {
    setBusy(true);
    setError("");
    try {
      await deleteLoadTemplate(templateId);
      await loadTemplates();
    } catch (err) {
      setError(err?.message || "Could not delete template.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel>
      <PanelHeader
        title="Recurring lane templates"
        description="Save standard lanes to dispatch repeat loads with one click."
        action={
          <Button size="sm" variant="secondary" onClick={() => setOpenCreate((v) => !v)}>
            {openCreate ? "Cancel" : "New template"}
          </Button>
        }
      />
      {error ? <div className="px-5 pt-3"><Alert tone="error">{error}</Alert></div> : null}
      {notice ? <div className="px-5 pt-3"><Alert tone="success">{notice}</Alert></div> : null}

      {openCreate ? (
        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 border-b border-ink-700 p-5 sm:grid-cols-3 text-xs">
          <input required placeholder="Template name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
          <input required placeholder="Shipper name" value={form.shipperName} onChange={(e) => setForm((f) => ({ ...f, shipperName: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
          <input required placeholder="Commodity" value={form.commodity} onChange={(e) => setForm((f) => ({ ...f, commodity: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
          <input required placeholder="Origin city" value={form.originCity} onChange={(e) => setForm((f) => ({ ...f, originCity: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
          <input required maxLength={2} placeholder="Origin state (IL)" value={form.originState} onChange={(e) => setForm((f) => ({ ...f, originState: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
          <select value={form.equipmentType} onChange={(e) => setForm((f) => ({ ...f, equipmentType: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100">
            <option value="DRY_VAN">Dry van</option>
            <option value="REEFER">Reefer</option>
            <option value="FLATBED">Flatbed</option>
          </select>
          <input required placeholder="Dest city" value={form.destinationCity} onChange={(e) => setForm((f) => ({ ...f, destinationCity: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
          <input required maxLength={2} placeholder="Dest state (TX)" value={form.destinationState} onChange={(e) => setForm((f) => ({ ...f, destinationState: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
          <input required type="number" min="0" placeholder="Customer rate" value={form.customerRate} onChange={(e) => setForm((f) => ({ ...f, customerRate: e.target.value }))} className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
          <div className="sm:col-span-3 flex justify-end">
            <Button type="submit" size="sm" disabled={busy}>{busy ? "Saving…" : "Save template"}</Button>
          </div>
        </form>
      ) : null}

      {templates.length === 0 ? (
        <p className="px-5 py-4 text-xs text-mist-500">No load templates created yet.</p>
      ) : (
        <ul className="divide-y divide-ink-800 text-xs">
          {templates.map((t) => (
            <li key={t._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div>
                <span className="font-medium text-mist-100">{t.name}</span>{" "}
                <span className="text-mist-400">· {formatRoute(t.origin, t.destination)} · {formatEquipment(t.equipmentType)}</span>
              </div>
              <div className="flex gap-2">
                <Button size="sm" disabled={busy} onClick={() => handleSpawn(t._id)}>Create load</Button>
                <Button size="sm" variant="danger" disabled={busy} onClick={() => handleDelete(t._id)}>Delete</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
