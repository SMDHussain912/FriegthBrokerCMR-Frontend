"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Panel, PanelHeader } from "@/components/ui";
import { LoadingState } from "@/components/states";
import { formatDate } from "@/lib/format";

export default function IntegrationsPage() {
  const [adapters, setAdapters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    providerName: "",
    baseUrl: "",
    apiKey: "",
    enabled: true,
    timeoutMs: 8000,
    maxRetries: 2,
    resetCircuit: false,
  });

  const fetchAdapters = useCallback(async () => {
    const res = await fetch("/api/adapters/health", { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Failed to load integrations.");
    return data.summary || [];
  }, []);

  const reloadAdapters = useCallback(async () => {
    setBusy(true);
    try {
      setAdapters(await fetchAdapters());
    } finally {
      setBusy(false);
    }
  }, [fetchAdapters]);

  useEffect(() => {
    let active = true;
    fetchAdapters()
      .then((list) => { if (active) setAdapters(list); })
      .catch((err) => { if (active) setError(err?.message || "Failed to load integrations."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchAdapters]);

  async function handleSaveConfig(e) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        providerName: form.providerName,
        baseUrl: form.baseUrl,
        enabled: form.enabled,
        timeoutMs: Number(form.timeoutMs),
        maxRetries: Number(form.maxRetries),
        resetCircuit: form.resetCircuit,
      };
      if (form.apiKey.trim()) {
        payload.credentials = { apiKey: form.apiKey.trim() };
      }
      const res = await fetch(`/api/adapters/${editing.adapter}/config`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to save adapter configuration.");
      setNotice(`Saved configuration for ${editing.label}.`);
      setEditing(null);
      await reloadAdapters();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleTestHealth(adapterType) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/adapters/${adapterType}/test`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.error || `Health check failed for ${adapterType}.`);
      }
      setNotice(`Health check passed for ${adapterType} (${data.latencyMs}ms).`);
      await reloadAdapters();
    } catch (err) {
      setError(err.message);
      await reloadAdapters();
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState label="Loading external integrations…" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-mist-50">External Integrations & Provider Health</h1>
        <p className="text-sm text-mist-400">
          Configure encrypted provider credentials, timeouts, retries, circuit breakers, and test live connectivity.
        </p>
      </div>

      {error ? <Alert variant="danger">{error}</Alert> : null}
      {notice ? <Alert variant="success">{notice}</Alert> : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {adapters.map((a) => (
          <Panel key={a.adapter} className="p-4 flex flex-col justify-between space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-mist-100">{a.label}</span>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-medium uppercase ${
                    a.health?.status === "healthy"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : a.health?.status === "unhealthy"
                      ? "bg-fail-500/20 text-fail-300"
                      : "bg-ink-800 text-mist-400"
                  }`}
                >
                  {a.health?.status || "unconfigured"}
                </span>
              </div>
              <div className="text-xs text-mist-400">
                Adapter: <span className="font-mono text-mist-300">{a.adapter}</span> · Circuit:{" "}
                <span className="font-mono text-mist-200">{a.circuitBreaker?.state || "CLOSED"}</span>
              </div>
              {a.health?.lastLatencyMs != null ? (
                <div className="text-[11px] text-mist-400">
                  Last latency: {a.health.lastLatencyMs}ms · Source: {formatDate(a.health.lastSourceTimestamp)}
                </div>
              ) : null}
              {a.health?.lastError ? (
                <div className="text-[11px] text-fail-300 truncate" title={a.health.lastError}>
                  Error: {a.health.lastError}
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-ink-800">
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setEditing(a);
                  setForm({
                    providerName: a.providerName || a.adapter,
                    baseUrl: a.baseUrl || "",
                    apiKey: "",
                    enabled: Boolean(a.enabled),
                    timeoutMs: a.timeoutMs ?? 8000,
                    maxRetries: a.maxRetries ?? 2,
                    resetCircuit: false,
                  });
                }}
              >
                Configure
              </Button>
              <Button size="sm" disabled={busy || !a.configured} onClick={() => handleTestHealth(a.adapter)}>
                Test
              </Button>
            </div>
          </Panel>
        ))}
      </div>

      {editing ? (
        <Panel>
          <PanelHeader title={`Configure ${editing.label}`} description={`Adapter key: ${editing.adapter}`} />
          <form onSubmit={handleSaveConfig} className="p-5 grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
            <label className="text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Provider Name</span>
              <input
                value={form.providerName}
                onChange={(e) => setForm((f) => ({ ...f, providerName: e.target.value }))}
                className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
              />
            </label>
            <label className="text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Base Endpoint URL</span>
              <input
                value={form.baseUrl}
                onChange={(e) => setForm((f) => ({ ...f, baseUrl: e.target.value }))}
                placeholder="https://api.provider.com/v1"
                className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
              />
            </label>
            <label className="text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">API Key / Secret (encrypted at rest)</span>
              <input
                type="password"
                value={form.apiKey}
                onChange={(e) => setForm((f) => ({ ...f, apiKey: e.target.value }))}
                placeholder="Leave blank to keep existing key"
                className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Timeout (ms)</span>
                <input
                  type="number"
                  min="500"
                  max="60000"
                  value={form.timeoutMs}
                  onChange={(e) => setForm((f) => ({ ...f, timeoutMs: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <label className="text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Max Retries</span>
                <input
                  type="number"
                  min="0"
                  max="5"
                  value={form.maxRetries}
                  onChange={(e) => setForm((f) => ({ ...f, maxRetries: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-mist-200">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
              />
              Enable integration
            </label>
            <label className="flex items-center gap-2 text-mist-200">
              <input
                type="checkbox"
                checked={form.resetCircuit}
                onChange={(e) => setForm((f) => ({ ...f, resetCircuit: e.target.checked }))}
              />
              Reset circuit breaker to CLOSED
            </label>
            <div className="sm:col-span-2 flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={busy}>Save Configuration</Button>
            </div>
          </form>
        </Panel>
      ) : null}
    </div>
  );
}
