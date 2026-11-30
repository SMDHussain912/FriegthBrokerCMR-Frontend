"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Panel, PanelHeader } from "@/components/ui";
import { LoadingState } from "@/components/states";

export default function AIAssistantPage() {
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [advisory, setAdvisory] = useState(null);

  const [question, setQuestion] = useState("How many unassigned loads do we have?");
  const [rateForm, setRateForm] = useState({
    originState: "TX",
    destinationState: "IL",
    distanceMiles: 950,
    equipmentType: "DRY_VAN",
  });

  const fetchMetrics = useCallback(async () => {
    const res = await fetch("/api/ai/models/metrics", { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Failed to load AI model metrics.");
    return data;
  }, []);

  useEffect(() => {
    let active = true;
    fetchMetrics()
      .then((d) => { if (active) setMetrics(d); })
      .catch((err) => { if (active) setError(err?.message || "Failed to load AI metrics."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchMetrics]);

  async function runAdvisory(path, payload) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/ai/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload || {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "AI request failed.");
      setAdvisory(data.advisory);
      setMetrics(await fetchMetrics().catch(() => metrics));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleReview(action) {
    if (!advisory?.id) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/ai/recommendations/${advisory.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          overrideReason: action === "overridden" ? "Dispatcher human override applied" : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to record review.");
      setAdvisory((a) => (a ? { ...a, reviewStatus: action } : a));
      setNotice(`Human ${action} decision recorded in audit log.`);
      setMetrics(await fetchMetrics().catch(() => metrics));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState label="Loading AI Freight Assistant…" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-mist-50">AI Freight Operations Assistant</h1>
        <p className="text-sm text-mist-400">
          Explainable, advisory-only intelligence. Carrier approvals and load dispatch always remain under human control.
        </p>
      </div>

      {error ? <Alert variant="danger">{error}</Alert> : null}
      {notice ? <Alert variant="success">{notice}</Alert> : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <Panel className="p-4">
          <div className="text-[10px] uppercase text-mist-500">Recommendations</div>
          <div className="mt-1 text-2xl font-semibold text-mist-50">{metrics?.telemetry?.totalRecommendations ?? 0}</div>
        </Panel>
        <Panel className="p-4">
          <div className="text-[10px] uppercase text-mist-500">Human Accepted</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-300">{metrics?.telemetry?.accepted ?? 0}</div>
        </Panel>
        <Panel className="p-4">
          <div className="text-[10px] uppercase text-mist-500">Human Overridden</div>
          <div className="mt-1 text-2xl font-semibold text-amber-300">{metrics?.telemetry?.overridden ?? 0}</div>
        </Panel>
        <Panel className="p-4">
          <div className="text-[10px] uppercase text-mist-500">Acceptance Rate</div>
          <div className="mt-1 text-2xl font-semibold text-mist-50">{metrics?.telemetry?.acceptanceRatePct ?? 100}%</div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Natural-Language Operational Assistant" description="Ask live questions about your tenant's loads and compliant carriers." />
          <div className="p-5 space-y-3 text-xs">
            <textarea
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
            />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy} onClick={() => runAdvisory("assistant", { question })}>Ask Assistant</Button>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => runAdvisory("anomalies", {})}>Scan Anomalies & Duplicates</Button>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => runAdvisory("customer-profitability", {})}>Analyze Profitability</Button>
            </div>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Rate & Margin Advisor" description="Compute target customer rate and carrier pay from lane history." />
          <div className="p-5 grid grid-cols-2 gap-3 text-xs">
            <label className="text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Origin State</span>
              <input value={rateForm.originState} onChange={(e) => setRateForm((f) => ({ ...f, originState: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
            </label>
            <label className="text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Destination State</span>
              <input value={rateForm.destinationState} onChange={(e) => setRateForm((f) => ({ ...f, destinationState: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
            </label>
            <label className="text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Distance (mi)</span>
              <input type="number" min="10" value={rateForm.distanceMiles} onChange={(e) => setRateForm((f) => ({ ...f, distanceMiles: Number(e.target.value) }))} className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100" />
            </label>
            <label className="text-mist-300">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Equipment</span>
              <select value={rateForm.equipmentType} onChange={(e) => setRateForm((f) => ({ ...f, equipmentType: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100">
                <option value="DRY_VAN">Dry Van</option>
                <option value="REEFER">Reefer</option>
                <option value="FLATBED">Flatbed</option>
              </select>
            </label>
            <div className="col-span-2 flex justify-end">
              <Button size="sm" disabled={busy} onClick={() => runAdvisory("rate-recommendation", rateForm)}>Generate Rate Advisory</Button>
            </div>
          </div>
        </Panel>
      </div>

      {advisory ? (
        <Panel>
          <PanelHeader
            title={`Advisory Output — ${advisory.featureType}`}
            description={`Model: ${advisory.modelVersion} · Confidence: ${Math.round((advisory.confidence || 0) * 100)}% · Status: ${advisory.reviewStatus}`}
            action={
              <div className="flex gap-2">
                <Button size="sm" disabled={busy || advisory.reviewStatus !== "pending"} onClick={() => handleReview("accepted")}>Accept</Button>
                <Button size="sm" variant="secondary" disabled={busy || advisory.reviewStatus !== "pending"} onClick={() => handleReview("overridden")}>Override</Button>
              </div>
            }
          />
          <div className="p-5 space-y-4 text-xs">
            <div className="rounded-lg border border-brand-500/30 bg-brand-500/10 p-3 text-mist-100">{advisory.summary}</div>
            <div>
              <div className="mb-2 text-[10px] uppercase text-mist-500">Supporting Factors</div>
              <div className="space-y-1.5">
                {(advisory.supportingFactors || []).map((f, idx) => (
                  <div key={idx} className="flex items-center justify-between rounded bg-ink-850 px-3 py-2">
                    <span className="font-medium text-mist-200">{f.factor}</span>
                    <span className="text-mist-400">{f.detail}</span>
                  </div>
                ))}
              </div>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-ink-700 bg-ink-950 p-3 text-[11px] text-mist-300">
              {JSON.stringify(advisory.recommendation, null, 2)}
            </pre>
          </div>
        </Panel>
      ) : null}
    </div>
  );
}
