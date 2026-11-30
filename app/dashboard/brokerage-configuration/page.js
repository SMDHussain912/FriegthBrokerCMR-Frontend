"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Panel, PanelHeader } from "@/components/ui";
import { EmptyState, LoadingState } from "@/components/states";
import {
  getCompanySecuritySettings,
  getVettingConfiguration,
  listVettingConfigAudit,
  updateCompanySecuritySettings,
  updateVettingConfiguration,
} from "@/lib/data";
import { formatDate } from "@/lib/format";

export default function BrokerageConfigurationPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [auditEvents, setAuditEvents] = useState([]);

  const [vetting, setVetting] = useState({
    minimumAuthorityDays: 90,
    minimumLiabilityLimit: 1000000,
    minimumCargoLimit: 100000,
    maxUnsafeDrivingPercentile: 75,
    maxEvidenceAgeDays: 14,
    disallowConditionalSafety: true,
    requireReeferEndorsementForReefer: true,
  });

  const [security, setSecurity] = useState({
    requireMfa: false,
    sessionTimeoutMinutes: 60,
    maxConcurrentSessions: 5,
    requireTrustedDevice: false,
  });

  const fetchConfigPayload = useCallback(async () => {
    const [vetRes, auditRes, activeRes] = await Promise.all([
      getVettingConfiguration(),
      listVettingConfigAudit().catch(() => ({ auditLog: [] })),
      fetch("/api/companies/active", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
    ]);
    const secRes = activeRes?.companyId
      ? await getCompanySecuritySettings(activeRes.companyId).catch(() => null)
      : null;
    return { vetRes, auditRes, activeRes, secRes };
  }, []);

  const applyConfigPayload = useCallback(({ vetRes, auditRes, activeRes, secRes }) => {
    const cfg = vetRes?.configuration || {};
    setVetting({
      minimumAuthorityDays: Number(cfg.minimumAuthorityDays ?? 90),
      minimumLiabilityLimit: Number(cfg.minimumLiabilityLimit ?? 1000000),
      minimumCargoLimit: Number(cfg.minimumCargoLimit ?? 100000),
      maxUnsafeDrivingPercentile: Number(cfg.maxUnsafeDrivingPercentile ?? 75),
      maxEvidenceAgeDays: Number(cfg.maxEvidenceAgeDays ?? 14),
      disallowConditionalSafety: Boolean(cfg.disallowConditionalSafety ?? true),
      requireReeferEndorsementForReefer: Boolean(cfg.requireReeferEndorsementForReefer ?? true),
    });
    setAuditEvents(auditRes?.auditLog || []);
    if (activeRes?.companyId) {
      setCompanyId(activeRes.companyId);
      if (secRes?.securitySettings) {
        setSecurity({
          requireMfa: Boolean(secRes.securitySettings.requireMfa),
          sessionTimeoutMinutes: Number(secRes.securitySettings.sessionTimeoutMinutes ?? 60),
          maxConcurrentSessions: Number(secRes.securitySettings.maxConcurrentSessions ?? 5),
          requireTrustedDevice: Boolean(secRes.securitySettings.requireTrustedDevice),
        });
      }
    }
  }, []);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      applyConfigPayload(await fetchConfigPayload());
    } catch (err) {
      setError(err?.message || "Could not load configuration.");
    } finally {
      setLoading(false);
    }
  }, [fetchConfigPayload, applyConfigPayload]);

  useEffect(() => {
    let active = true;
    fetchConfigPayload()
      .then((payload) => { if (active) applyConfigPayload(payload); })
      .catch((err) => { if (active) setError(err?.message || "Could not load configuration."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchConfigPayload, applyConfigPayload]);

  async function handleSaveVetting(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await updateVettingConfiguration({
        minimumAuthorityDays: Number(vetting.minimumAuthorityDays),
        minimumLiabilityLimit: Number(vetting.minimumLiabilityLimit),
        minimumCargoLimit: Number(vetting.minimumCargoLimit),
        maxUnsafeDrivingPercentile: Number(vetting.maxUnsafeDrivingPercentile),
        maxEvidenceAgeDays: Number(vetting.maxEvidenceAgeDays),
        disallowConditionalSafety: Boolean(vetting.disallowConditionalSafety),
        requireReeferEndorsementForReefer: Boolean(vetting.requireReeferEndorsementForReefer),
      });
      setNotice("Carrier vetting thresholds updated.");
      await loadConfig();
    } catch (err) {
      setError(err?.message || "Could not save vetting configuration.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveSecurity(e) {
    e.preventDefault();
    if (!companyId) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await updateCompanySecuritySettings(companyId, {
        requireMfa: Boolean(security.requireMfa),
        sessionTimeoutMinutes: Number(security.sessionTimeoutMinutes),
        maxConcurrentSessions: Number(security.maxConcurrentSessions),
        requireTrustedDevice: Boolean(security.requireTrustedDevice),
      });
      setNotice("Company security policy updated.");
    } catch (err) {
      setError(err?.message || "Could not update security policy.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PanelHeader title="Brokerage & security configuration" description="Configure mandatory carrier vetting thresholds, company MFA/session policies, and review threshold audit history." />
      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      {loading ? (
        <LoadingState label="Loading brokerage policy…" />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Panel>
            <PanelHeader title="Carrier vetting policy" description="Minimum compliance thresholds enforced server-side before load assignment." />
            <form onSubmit={handleSaveVetting} className="space-y-4 p-5 text-xs text-mist-200">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label>
                  <span className="mb-1 block text-[10px] uppercase text-mist-500">Min authority age (days)</span>
                  <input type="number" min="0" value={vetting.minimumAuthorityDays} onChange={(e) => setVetting((v) => ({ ...v, minimumAuthorityDays: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100" />
                </label>
                <label>
                  <span className="mb-1 block text-[10px] uppercase text-mist-500">Min auto liability ($)</span>
                  <input type="number" min="0" step="50000" value={vetting.minimumLiabilityLimit} onChange={(e) => setVetting((v) => ({ ...v, minimumLiabilityLimit: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100" />
                </label>
                <label>
                  <span className="mb-1 block text-[10px] uppercase text-mist-500">Min cargo coverage ($)</span>
                  <input type="number" min="0" step="10000" value={vetting.minimumCargoLimit} onChange={(e) => setVetting((v) => ({ ...v, minimumCargoLimit: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100" />
                </label>
                <label>
                  <span className="mb-1 block text-[10px] uppercase text-mist-500">Max unsafe driving (%)</span>
                  <input type="number" min="0" max="100" value={vetting.maxUnsafeDrivingPercentile} onChange={(e) => setVetting((v) => ({ ...v, maxUnsafeDrivingPercentile: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100" />
                </label>
                <label>
                  <span className="mb-1 block text-[10px] uppercase text-mist-500">Max evidence age (days)</span>
                  <input type="number" min="1" max="90" value={vetting.maxEvidenceAgeDays} onChange={(e) => setVetting((v) => ({ ...v, maxEvidenceAgeDays: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100" />
                </label>
              </div>
              <label className="flex items-center justify-between pt-1">
                <span>Block conditional safety ratings by default</span>
                <input type="checkbox" checked={vetting.disallowConditionalSafety} onChange={(e) => setVetting((v) => ({ ...v, disallowConditionalSafety: e.target.checked }))} />
              </label>
              <label className="flex items-center justify-between">
                <span>Require reefer endorsement for refrigerated loads</span>
                <input type="checkbox" checked={vetting.requireReeferEndorsementForReefer} onChange={(e) => setVetting((v) => ({ ...v, requireReeferEndorsementForReefer: e.target.checked }))} />
              </label>
              <Button type="submit" size="sm" disabled={saving}>{saving ? "Saving…" : "Save vetting policy"}</Button>
            </form>
          </Panel>

          <Panel>
            <PanelHeader title="Company security & MFA policy" description="Requires owner or admin privileges for the active tenant." />
            {!companyId ? (
              <EmptyState title="No production company active" description="Select an active company to edit tenant security settings." />
            ) : (
              <form onSubmit={handleSaveSecurity} className="space-y-4 p-5 text-xs text-mist-200">
                <label className="flex items-center justify-between">
                  <span>Require MFA for all company members</span>
                  <input type="checkbox" checked={security.requireMfa} onChange={(e) => setSecurity((s) => ({ ...s, requireMfa: e.target.checked }))} />
                </label>
                <label className="flex items-center justify-between">
                  <span>Require trusted device verification</span>
                  <input type="checkbox" checked={security.requireTrustedDevice} onChange={(e) => setSecurity((s) => ({ ...s, requireTrustedDevice: e.target.checked }))} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] uppercase text-mist-500">Session timeout (minutes)</span>
                  <input type="number" min="5" max="1440" value={security.sessionTimeoutMinutes} onChange={(e) => setSecurity((s) => ({ ...s, sessionTimeoutMinutes: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] uppercase text-mist-500">Max concurrent sessions per user</span>
                  <input type="number" min="1" max="50" value={security.maxConcurrentSessions} onChange={(e) => setSecurity((s) => ({ ...s, maxConcurrentSessions: e.target.value }))} className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100" />
                </label>
                <Button type="submit" size="sm" disabled={saving}>{saving ? "Updating…" : "Update security policy"}</Button>
              </form>
            )}
          </Panel>
        </div>
      )}

      <Panel>
        <PanelHeader title="Configuration audit trail" description="Recent threshold and vetting rule changes for the active company." />
        {auditEvents.length === 0 ? (
          <EmptyState title="No threshold audits logged yet" description="Threshold updates are recorded automatically." />
        ) : (
          <ul className="divide-y divide-ink-800 text-xs">
            {auditEvents.slice(0, 10).map((a) => (
              <li key={a._id} className="flex items-center justify-between px-5 py-3">
                <span className="text-mist-200">{a.summary || a.action}</span>
                <span className="text-mist-500">{formatDate(a.occurredAt || a.createdAt, { withTime: true })}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
