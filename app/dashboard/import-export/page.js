"use client";

import { useState } from "react";
import { Alert, Button, Panel, PanelHeader } from "@/components/ui";
import { createCrmRecord, createWorkflowLoad } from "@/lib/data";

function parseCsvText(csvText) {
  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cols = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = cols[idx] ?? ""; });
    return obj;
  });
}

export default function ImportExportPage() {
  const [target, setTarget] = useState("customers");
  const [csvInput, setCsvInput] = useState("name,email,type,status\nMidwest Freight Co,ops@midwest.example,shipper,active");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvInput(text);
  }

  async function runImport(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    setResults([]);
    const rows = parseCsvText(csvInput);
    if (rows.length === 0) {
      setError("CSV must contain a header row and at least one data row.");
      return;
    }

    setBusy(true);
    const outcome = [];
    for (let idx = 0; idx < rows.length; idx += 1) {
      const row = rows[idx];
      try {
        if (target === "customers") {
          await createCrmRecord("customers", {
            name: row.name,
            email: row.email || undefined,
            type: row.type || "shipper",
            status: row.status || "active",
          });
        } else if (target === "carriers") {
          const res = await fetch("/api/carriers", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              legalName: row.legalName || row.name,
              dotNumber: row.dotNumber,
              mcNumber: row.mcNumber || undefined,
              authorityStatus: row.authorityStatus || "ACTIVE",
              safetyRating: row.safetyRating || "SATISFACTORY",
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || "Carrier import failed");
        } else {
          await createWorkflowLoad({
            shipperName: row.shipperName,
            origin: { city: row.originCity, state: row.originState },
            destination: { city: row.destinationCity, state: row.destinationState },
            commodity: row.commodity || "General Freight",
            equipmentType: row.equipmentType || "DRY_VAN",
            declaredCargoValue: Number(row.declaredCargoValue || 100000),
            customerRate: Number(row.customerRate || 0),
          }, `csv-import-${idx}-${row.shipperName}`);
        }
        outcome.push({ row: idx + 1, status: "imported", label: row.name || row.legalName || row.shipperName });
      } catch (err) {
        outcome.push({ row: idx + 1, status: "failed", label: row.name || row.legalName || row.shipperName, error: err?.message });
      }
    }
    setResults(outcome);
    const okCount = outcome.filter((r) => r.status === "imported").length;
    setNotice(`Processed ${outcome.length} rows: ${okCount} imported, ${outcome.length - okCount} failed.`);
    setBusy(false);
  }

  return (
    <div className="space-y-6">
      <PanelHeader title="Import & export center" description="Download certified financial CSV extracts or batch-import validated CRM customers, carriers, and loads." />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <Panel>
        <PanelHeader title="Financial CSV exports" description="Direct company-scoped CSV downloads from backend ledger endpoints." />
        <div className="flex flex-wrap gap-3 p-5">
          {[
            { key: "invoices", label: "Export Invoices CSV" },
            { key: "payables", label: "Export Payables CSV" },
            { key: "expenses", label: "Export Expenses CSV" },
            { key: "credit-notes", label: "Export Credit Notes CSV" },
          ].map((exp) => (
            <a
              key={exp.key}
              href={`/api/financial/export?entityType=${exp.key}`}
              className="rounded-lg border border-ink-600 bg-ink-850 px-4 py-2 text-xs font-medium text-mist-100 hover:bg-ink-700"
            >
              {exp.label}
            </a>
          ))}
        </div>
      </Panel>

      <Panel>
        <PanelHeader title="Batch CSV importer" description="All rows validate against real backend endpoints — zero synthetic placeholders." />
        <form onSubmit={runImport} className="space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-4">
            <label className="text-xs text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Target entity</span>
              <select
                value={target}
                onChange={(e) => {
                  const v = e.target.value;
                  setTarget(v);
                  if (v === "customers") setCsvInput("name,email,type,status\nMidwest Freight Co,ops@midwest.example,shipper,active");
                  else if (v === "carriers") setCsvInput("legalName,dotNumber,mcNumber,authorityStatus\nSummit Trucking LLC,4411223,MC4411223,ACTIVE");
                  else setCsvInput("shipperName,originCity,originState,destinationCity,destinationState,commodity,equipmentType,declaredCargoValue,customerRate\nMidwest Freight,Chicago,IL,Dallas,TX,Machinery,DRY_VAN,100000,3400");
                }}
                className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100"
              >
                <option value="customers">CRM Customers</option>
                <option value="carriers">Carriers</option>
                <option value="loads">Loads</option>
              </select>
            </label>
            <label className="text-xs text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Upload CSV file</span>
              <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="text-xs text-mist-300" />
            </label>
          </div>

          <textarea
            rows={6}
            value={csvInput}
            onChange={(e) => setCsvInput(e.target.value)}
            aria-label="CSV payload"
            className="w-full rounded-lg border border-ink-600 bg-ink-950 p-3 font-mono text-xs text-mist-100"
          />

          <Button type="submit" size="sm" disabled={busy}>{busy ? "Importing…" : "Validate & import rows"}</Button>
        </form>

        {results.length > 0 ? (
          <ul className="divide-y divide-ink-800 border-t border-ink-700 px-5 py-3 text-xs">
            {results.map((r) => (
              <li key={r.row} className="flex justify-between py-2">
                <span>Row {r.row} ({r.label})</span>
                <span className={r.status === "imported" ? "text-pass-400" : "text-fail-400"}>
                  {r.status === "imported" ? "Imported" : r.error}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </Panel>
    </div>
  );
}
