"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Panel, PanelHeader } from "@/components/ui";
import { EmptyState, LoadingState } from "@/components/states";
import { formatDate } from "@/lib/format";

const TABS = [
  { id: "overview", label: "Usage & Lifecycle" },
  { id: "roles", label: "Custom Roles" },
  { id: "security", label: "Security & Sessions" },
  { id: "policies", label: "Policies & Retention" },
  { id: "branding", label: "Branding & Flags" },
  { id: "audit", label: "Audit Search & Export" },
];

export default function EnterpriseAdminPage() {
  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [config, setConfig] = useState(null);
  const [usage, setUsage] = useState(null);
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [auditEvents, setAuditEvents] = useState([]);
  const [retentionPreview, setRetentionPreview] = useState(null);

  const [roleForm, setRoleForm] = useState({ name: "", description: "", permissions: ["VIEW_LOADS"] });
  const [auditQuery, setAuditQuery] = useState({ q: "", severity: "" });
  const [flagKey, setFlagKey] = useState("");
  const [offboardReason, setOffboardReason] = useState("Customer requested account closure");

  const fetchAdminPayload = useCallback(async () => {
    const [cfgRes, usageRes, rolesRes, sessRes, auditRes] = await Promise.all([
      fetch("/api/admin/config", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
      fetch("/api/admin/usage", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
      fetch("/api/admin/roles", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
      fetch("/api/admin/sessions", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
      fetch("/api/admin/audit-logs?limit=50", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
    ]);
    return { cfgRes, usageRes, rolesRes, sessRes, auditRes };
  }, []);

  const applyAdminPayload = useCallback(({ cfgRes, usageRes, rolesRes, sessRes, auditRes }) => {
    if (cfgRes?.code === "FORBIDDEN_PERMISSION" || cfgRes?.code === "MEMBERSHIP_REQUIRED") {
      setForbidden(true);
      return;
    }
    setForbidden(false);
    if (cfgRes?.config) setConfig(cfgRes.config);
    if (usageRes?.usage) setUsage(usageRes);
    setRoles(rolesRes?.roles || []);
    setPermissions(rolesRes?.availablePermissions || []);
    setSessions(sessRes?.sessions || []);
    setAuditEvents(auditRes?.events || []);
  }, []);

  const reloadAdmin = useCallback(async () => {
    setBusy(true);
    try {
      applyAdminPayload(await fetchAdminPayload());
    } finally {
      setBusy(false);
    }
  }, [fetchAdminPayload, applyAdminPayload]);

  useEffect(() => {
    let active = true;
    fetchAdminPayload()
      .then((payload) => { if (active) applyAdminPayload(payload); })
      .catch((err) => { if (active) setError(err?.message || "Failed to load enterprise admin console."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchAdminPayload, applyAdminPayload]);

  async function saveSection(section, payload, label) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/admin/config/${section}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Could not update ${label}.`);
      setConfig(data.config);
      setNotice(`${label} saved.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateRole(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(roleForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to create custom role.");
      setRoleForm({ name: "", description: "", permissions: ["VIEW_LOADS"] });
      setNotice(`Custom role "${data.role?.name}" created.`);
      await reloadAdmin();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteRole(roleId) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/roles/${roleId}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to delete role.");
      setNotice("Custom role deleted.");
      await reloadAdmin();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeSession(sessionId) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/sessions/${sessionId}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to revoke session.");
      setNotice("Session revoked.");
      await reloadAdmin();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRunRetention(dryRun) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/retention/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dryRun }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Retention policy execution failed.");
      setRetentionPreview(data.result);
      setNotice(dryRun ? "Retention dry-run complete." : "Retention policy executed.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSearchAudit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (auditQuery.q) params.set("q", auditQuery.q);
      if (auditQuery.severity) params.set("severity", auditQuery.severity);
      const res = await fetch(`/api/admin/audit-logs?${params.toString()}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Audit search failed.");
      setAuditEvents(data.events || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleLifecycle(action) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/admin/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "offboarding" ? { reason: offboardReason } : {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Tenant ${action} failed.`);
      setNotice(action === "onboarding" ? "Tenant onboarding completed and activated." : `Tenant offboarded (${data.sessionsRevoked || 0} sessions revoked).`);
      await reloadAdmin();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState label="Loading enterprise administration…" />;
  if (forbidden) {
    return (
      <Panel>
        <PanelHeader
          title="Enterprise administration"
          description="Admin or company owner permissions are required to access this console."
        />
        <div className="p-5">
          <Alert tone="error">
            Access denied: your current role does not have permission to manage company administration settings.
          </Alert>
        </div>
      </Panel>
    );
  }

  const flagsObj = config?.featureFlags && typeof config.featureFlags === "object" ? config.featureFlags : {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-mist-50">Enterprise Administration</h1>
          <p className="text-sm text-mist-400">Manage tenant lifecycle, custom RBAC roles, security policies, retention, branding, and audit exports.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === t.id
                  ? "bg-brand-500/20 text-brand-300 ring-1 ring-inset ring-brand-500/30"
                  : "bg-ink-850 text-mist-400 hover:bg-ink-800 hover:text-mist-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error ? <Alert variant="danger">{error}</Alert> : null}
      {notice ? <Alert variant="success">{notice}</Alert> : null}

      {tab === "overview" && config ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Panel className="p-4">
              <div className="text-xs text-mist-500 uppercase">Active Users</div>
              <div className="mt-1 text-2xl font-semibold text-mist-50">{usage?.usage?.activeUsers ?? 0} / {usage?.limits?.maxUsers ?? 100}</div>
              <div className="mt-1 text-xs text-mist-400">{usage?.utilizationPct?.users ?? 0}% of seat limit</div>
            </Panel>
            <Panel className="p-4">
              <div className="text-xs text-mist-500 uppercase">Monthly Loads</div>
              <div className="mt-1 text-2xl font-semibold text-mist-50">{usage?.usage?.monthlyLoads ?? 0} / {usage?.limits?.maxMonthlyLoads ?? 5000}</div>
              <div className="mt-1 text-xs text-mist-400">{usage?.utilizationPct?.monthlyLoads ?? 0}% of monthly quota</div>
            </Panel>
            <Panel className="p-4">
              <div className="text-xs text-mist-500 uppercase">Document Storage</div>
              <div className="mt-1 text-2xl font-semibold text-mist-50">{usage?.usage?.storageMb ?? 0} MB / {usage?.limits?.maxStorageMb ?? 10240} MB</div>
              <div className="mt-1 text-xs text-mist-400">{usage?.utilizationPct?.storage ?? 0}% used</div>
            </Panel>
          </div>

          <Panel>
            <PanelHeader title="Usage Limits" description="Configure company-level quotas for users, monthly loads, and storage." />
            <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-3 text-xs">
              <label className="text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Max Users</span>
                <input
                  type="number"
                  min="1"
                  value={config.usageLimits?.maxUsers ?? 100}
                  onChange={(e) => setConfig((c) => ({ ...c, usageLimits: { ...c.usageLimits, maxUsers: Number(e.target.value) } }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <label className="text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Max Monthly Loads</span>
                <input
                  type="number"
                  min="1"
                  value={config.usageLimits?.maxMonthlyLoads ?? 5000}
                  onChange={(e) => setConfig((c) => ({ ...c, usageLimits: { ...c.usageLimits, maxMonthlyLoads: Number(e.target.value) } }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <label className="text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Max Storage (MB)</span>
                <input
                  type="number"
                  min="100"
                  value={config.usageLimits?.maxStorageMb ?? 10240}
                  onChange={(e) => setConfig((c) => ({ ...c, usageLimits: { ...c.usageLimits, maxStorageMb: Number(e.target.value) } }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <div className="sm:col-span-3 flex justify-end">
                <Button size="sm" disabled={busy} onClick={() => saveSection("usageLimits", config.usageLimits, "Usage limits")}>Save Usage Limits</Button>
              </div>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Tenant Onboarding & Offboarding" description={`Current status: ${config.status}`} />
            <div className="p-5 flex flex-wrap items-end justify-between gap-4 text-xs">
              <div className="space-y-2">
                <div className="text-mist-300">Provision default vetting policies and activate tenant workspace.</div>
                <Button size="sm" disabled={busy} onClick={() => handleLifecycle("onboarding")}>Complete Tenant Onboarding</Button>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-mist-300">
                  <span className="mb-1 block text-[10px] uppercase text-mist-500">Offboarding Reason</span>
                  <input
                    type="text"
                    value={offboardReason}
                    onChange={(e) => setOffboardReason(e.target.value)}
                    className="w-64 rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                  />
                </label>
                <Button size="sm" variant="danger" disabled={busy} onClick={() => handleLifecycle("offboarding")}>Offboard & Suspend Tenant</Button>
              </div>
            </div>
          </Panel>
        </div>
      ) : null}

      {tab === "roles" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Panel>
            <PanelHeader title="Create Custom Role" description="Define company-specific roles with granular RBAC permissions." />
            <form onSubmit={handleCreateRole} className="p-5 space-y-4 text-xs">
              <label className="block text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Role Name</span>
                <input
                  required
                  value={roleForm.name}
                  onChange={(e) => setRoleForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Regional Dispatch Lead"
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <label className="block text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Description</span>
                <input
                  value={roleForm.description}
                  onChange={(e) => setRoleForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Optional role scope summary"
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <div>
                <span className="mb-2 block text-[10px] uppercase text-mist-500">Permissions ({roleForm.permissions.length} selected)</span>
                <div className="max-h-56 overflow-y-auto rounded-lg border border-ink-700 bg-ink-950 p-3 grid grid-cols-1 gap-1.5">
                  {permissions.map((perm) => {
                    const checked = roleForm.permissions.includes(perm.key);
                    return (
                      <label key={perm.key} className="flex items-center gap-2 text-mist-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setRoleForm((f) => ({
                              ...f,
                              permissions: e.target.checked
                                ? [...f.permissions, perm.key]
                                : f.permissions.filter((p) => p !== perm.key),
                            }));
                          }}
                        />
                        <span className="font-mono text-[11px] text-mist-100">{perm.key}</span>
                        <span className="text-mist-500">— {perm.description}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <Button type="submit" size="sm" disabled={busy}>Create Custom Role</Button>
            </form>
          </Panel>

          <Panel>
            <PanelHeader title="Existing Custom Roles" description={`${roles.length} custom role(s) configured`} />
            <div className="divide-y divide-ink-800">
              {roles.length === 0 ? (
                <EmptyState title="No custom roles yet" description="Create a custom role to tailor permissions beyond built-in roles." />
              ) : (
                roles.map((r) => (
                  <div key={r.id} className="p-4 flex items-start justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-mist-100">{r.name}</div>
                      {r.description ? <div className="text-mist-400 mt-0.5">{r.description}</div> : null}
                      <div className="mt-2 flex flex-wrap gap-1">
                        {(r.permissions || []).slice(0, 6).map((p) => (
                          <span key={p} className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[10px] text-mist-300">{p}</span>
                        ))}
                        {(r.permissions || []).length > 6 ? (
                          <span className="text-[10px] text-mist-500">+{r.permissions.length - 6} more</span>
                        ) : null}
                      </div>
                    </div>
                    <Button size="sm" variant="danger" disabled={busy} onClick={() => handleDeleteRole(r.id)}>Delete</Button>
                  </div>
                ))
              )}
            </div>
          </Panel>
        </div>
      ) : null}

      {tab === "security" && config ? (
        <div className="space-y-6">
          <Panel>
            <PanelHeader title="Company Security & MFA Policy" description="Enforce MFA, trusted devices, and session limits across all company members." />
            <div className="p-5 grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
              <label className="flex items-center gap-2 text-mist-200">
                <input
                  type="checkbox"
                  checked={Boolean(config.securitySettings?.requireMfa)}
                  onChange={(e) => setConfig((c) => ({ ...c, securitySettings: { ...c.securitySettings, requireMfa: e.target.checked } }))}
                />
                Enforce MFA for all company users
              </label>
              <label className="flex items-center gap-2 text-mist-200">
                <input
                  type="checkbox"
                  checked={Boolean(config.securitySettings?.requireTrustedDevice)}
                  onChange={(e) => setConfig((c) => ({ ...c, securitySettings: { ...c.securitySettings, requireTrustedDevice: e.target.checked } }))}
                />
                Require trusted device verification
              </label>
              <label className="text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Session Timeout (minutes)</span>
                <input
                  type="number"
                  min="15"
                  value={config.securitySettings?.sessionTimeoutMinutes ?? 480}
                  onChange={(e) => setConfig((c) => ({ ...c, securitySettings: { ...c.securitySettings, sessionTimeoutMinutes: Number(e.target.value) } }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <label className="text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Max Concurrent Sessions</span>
                <input
                  type="number"
                  min="1"
                  value={config.securitySettings?.maxConcurrentSessions ?? 10}
                  onChange={(e) => setConfig((c) => ({ ...c, securitySettings: { ...c.securitySettings, maxConcurrentSessions: Number(e.target.value) } }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <div className="sm:col-span-2 flex justify-end">
                <Button size="sm" disabled={busy} onClick={() => saveSection("securitySettings", config.securitySettings, "Security policies")}>Save Security Policies</Button>
              </div>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Active Company Sessions" description={`${sessions.length} active session(s)`} />
            {sessions.length === 0 ? (
              <EmptyState title="No active sessions" description="Active user sessions for this company will appear here." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-ink-700 bg-ink-850 text-left text-[10px] uppercase text-mist-500">
                      <th className="px-4 py-2">User</th>
                      <th className="px-4 py-2">IP Address</th>
                      <th className="px-4 py-2">MFA / Trust</th>
                      <th className="px-4 py-2">Last Active</th>
                      <th className="px-4 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-800">
                    {sessions.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-2.5 text-mist-100">{s.user?.name || s.user?.email || "Unknown"}</td>
                        <td className="px-4 py-2.5 font-mono text-mist-400">{s.ipAddress || "—"}</td>
                        <td className="px-4 py-2.5 text-mist-300">{s.mfaVerified ? "MFA" : "Standard"} {s.trustedDevice ? "· Trusted" : ""}</td>
                        <td className="px-4 py-2.5 text-mist-400">{formatDate(s.lastActiveAt)}</td>
                        <td className="px-4 py-2.5 text-right">
                          <Button size="sm" variant="danger" disabled={busy} onClick={() => handleRevokeSession(s.id)}>Revoke</Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {tab === "policies" && config ? (
        <div className="space-y-6">
          <Panel>
            <PanelHeader title="Operational Approval Rules" description="Control dual-approval thresholds and carrier compliance signoff." />
            <div className="p-5 grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
              <label className="text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">High-Value Load Threshold ($)</span>
                <input
                  type="number"
                  min="0"
                  value={config.approvalRules?.highValueLoadThreshold ?? 25000}
                  onChange={(e) => setConfig((c) => ({ ...c, approvalRules: { ...c.approvalRules, highValueLoadThreshold: Number(e.target.value) } }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <label className="text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Dual Approval Above ($)</span>
                <input
                  type="number"
                  min="0"
                  value={config.approvalRules?.requireDualApprovalAbove ?? 50000}
                  onChange={(e) => setConfig((c) => ({ ...c, approvalRules: { ...c.approvalRules, requireDualApprovalAbove: Number(e.target.value) } }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <label className="flex items-center gap-2 text-mist-200">
                <input
                  type="checkbox"
                  checked={Boolean(config.approvalRules?.requireComplianceSignoffForNewCarrier ?? true)}
                  onChange={(e) => setConfig((c) => ({ ...c, approvalRules: { ...c.approvalRules, requireComplianceSignoffForNewCarrier: e.target.checked } }))}
                />
                Require compliance signoff for new carriers
              </label>
              <label className="flex items-center gap-2 text-mist-200">
                <input
                  type="checkbox"
                  checked={Boolean(config.approvalRules?.autoApproveLowRiskCarriers)}
                  onChange={(e) => setConfig((c) => ({ ...c, approvalRules: { ...c.approvalRules, autoApproveLowRiskCarriers: e.target.checked } }))}
                />
                Allow low-risk carrier auto-approval recommendation
              </label>
              <div className="sm:col-span-2 flex justify-end">
                <Button size="sm" disabled={busy} onClick={() => saveSection("approvalRules", config.approvalRules, "Approval rules")}>Save Approval Rules</Button>
              </div>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Notification Policies" description="Configure company-wide alert escalation and digest cadence." />
            <div className="p-5 grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
              <label className="text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Digest Frequency</span>
                <select
                  value={config.notificationPolicies?.digestFrequency ?? "realtime"}
                  onChange={(e) => setConfig((c) => ({ ...c, notificationPolicies: { ...c.notificationPolicies, digestFrequency: e.target.value } }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                >
                  <option value="realtime">Real-time</option>
                  <option value="hourly">Hourly</option>
                  <option value="daily">Daily</option>
                  <option value="off">Off</option>
                </select>
              </label>
              <label className="text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Late Load Escalation (min)</span>
                <input
                  type="number"
                  min="5"
                  value={config.notificationPolicies?.escalateLateLoadsMinutes ?? 30}
                  onChange={(e) => setConfig((c) => ({ ...c, notificationPolicies: { ...c.notificationPolicies, escalateLateLoadsMinutes: Number(e.target.value) } }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <label className="text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Expiry Lead Time (days)</span>
                <input
                  type="number"
                  min="1"
                  value={config.notificationPolicies?.notifyOnComplianceExpiryDays ?? 14}
                  onChange={(e) => setConfig((c) => ({ ...c, notificationPolicies: { ...c.notificationPolicies, notifyOnComplianceExpiryDays: Number(e.target.value) } }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <div className="sm:col-span-3 flex justify-end">
                <Button size="sm" disabled={busy} onClick={() => saveSection("notificationPolicies", config.notificationPolicies, "Notification policies")}>Save Notification Policies</Button>
              </div>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Data Retention Policy" description="Configure retention windows and evaluate archival eligibility." />
            <div className="p-5 grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
              <label className="text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Audit Log Retention (days)</span>
                <input
                  type="number"
                  min="30"
                  value={config.retentionPolicy?.auditLogDays ?? 365}
                  onChange={(e) => setConfig((c) => ({ ...c, retentionPolicy: { ...c.retentionPolicy, auditLogDays: Number(e.target.value) } }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <label className="text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Document Retention (days)</span>
                <input
                  type="number"
                  min="90"
                  value={config.retentionPolicy?.documentRetentionDays ?? 2555}
                  onChange={(e) => setConfig((c) => ({ ...c, retentionPolicy: { ...c.retentionPolicy, documentRetentionDays: Number(e.target.value) } }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <label className="text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Financial Record Retention (days)</span>
                <input
                  type="number"
                  min="365"
                  value={config.retentionPolicy?.financialRecordDays ?? 2555}
                  onChange={(e) => setConfig((c) => ({ ...c, retentionPolicy: { ...c.retentionPolicy, financialRecordDays: Number(e.target.value) } }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <div className="sm:col-span-3 flex flex-wrap justify-end gap-2">
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => handleRunRetention(true)}>Dry Run Retention</Button>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => handleRunRetention(false)}>Execute Archival</Button>
                <Button size="sm" disabled={busy} onClick={() => saveSection("retentionPolicy", config.retentionPolicy, "Retention policy")}>Save Retention Policy</Button>
              </div>
              {retentionPreview ? (
                <div className="sm:col-span-3 rounded-lg border border-ink-700 bg-ink-950 p-3 font-mono text-[11px] text-mist-300">
                  Eligible — Sessions: {retentionPreview.eligible?.sessionsToDelete}, Documents: {retentionPreview.eligible?.documentsToArchive}, Audit Events: {retentionPreview.eligible?.auditEventsToPrune}
                </div>
              ) : null}
            </div>
          </Panel>
        </div>
      ) : null}

      {tab === "branding" && config ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Panel>
            <PanelHeader title="Company Branding" description="White-label domain, support contact, and brand accent color." />
            <div className="p-5 space-y-3 text-xs">
              <label className="block text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Logo URL</span>
                <input
                  value={config.branding?.logoUrl ?? ""}
                  onChange={(e) => setConfig((c) => ({ ...c, branding: { ...c.branding, logoUrl: e.target.value } }))}
                  placeholder="https://cdn.example.com/logo.png"
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <label className="block text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Primary Brand Color</span>
                <input
                  value={config.branding?.primaryColor ?? "#2563EB"}
                  onChange={(e) => setConfig((c) => ({ ...c, branding: { ...c.branding, primaryColor: e.target.value } }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <label className="block text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Support Email</span>
                <input
                  type="email"
                  value={config.branding?.supportEmail ?? ""}
                  onChange={(e) => setConfig((c) => ({ ...c, branding: { ...c.branding, supportEmail: e.target.value } }))}
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <label className="block text-mist-300">
                <span className="mb-1 block text-[10px] uppercase text-mist-500">Custom Domain</span>
                <input
                  value={config.branding?.customDomain ?? ""}
                  onChange={(e) => setConfig((c) => ({ ...c, branding: { ...c.branding, customDomain: e.target.value } }))}
                  placeholder="portal.yourbrokerage.com"
                  className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
              </label>
              <Button size="sm" disabled={busy} onClick={() => saveSection("branding", config.branding, "Branding")}>Save Branding</Button>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Feature Flags" description="Enable or disable enterprise capabilities per tenant." />
            <div className="p-5 space-y-4 text-xs">
              <div className="flex gap-2">
                <input
                  value={flagKey}
                  onChange={(e) => setFlagKey(e.target.value)}
                  placeholder="e.g. ai_rate_advisor"
                  className="flex-1 rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
                />
                <Button
                  size="sm"
                  disabled={busy || !flagKey.trim()}
                  onClick={() => {
                    const next = { ...flagsObj, [flagKey.trim()]: true };
                    setFlagKey("");
                    saveSection("featureFlags", next, "Feature flags");
                  }}
                >
                  Add Flag
                </Button>
              </div>
              <div className="divide-y divide-ink-800">
                {Object.keys(flagsObj).length === 0 ? (
                  <p className="text-mist-500">No feature flags set yet.</p>
                ) : (
                  Object.entries(flagsObj).map(([k, v]) => (
                    <div key={k} className="py-2 flex items-center justify-between">
                      <span className="font-mono text-mist-200">{k}</span>
                      <Button
                        size="sm"
                        variant={v ? "primary" : "secondary"}
                        disabled={busy}
                        onClick={() => saveSection("featureFlags", { ...flagsObj, [k]: !v }, `Flag ${k}`)}
                      >
                        {v ? "Enabled" : "Disabled"}
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </Panel>
        </div>
      ) : null}

      {tab === "audit" ? (
        <Panel>
          <PanelHeader
            title="Audit Log Search & Export"
            description="Filter immutable company audit events and export compliance CSVs."
            action={
              <a
                href={`/api/admin/audit-logs?format=csv${auditQuery.q ? `&q=${encodeURIComponent(auditQuery.q)}` : ""}${auditQuery.severity ? `&severity=${encodeURIComponent(auditQuery.severity)}` : ""}`}
                download="audit-logs.csv"
                className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-1.5 text-xs text-mist-100 hover:bg-ink-700"
              >
                Export CSV
              </a>
            }
          />
          <form onSubmit={handleSearchAudit} className="p-4 border-b border-ink-800 flex flex-wrap gap-2 text-xs">
            <input
              value={auditQuery.q}
              onChange={(e) => setAuditQuery((q) => ({ ...q, q: e.target.value }))}
              placeholder="Search action, summary, entity..."
              className="flex-1 min-w-[200px] rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
            />
            <select
              value={auditQuery.severity}
              onChange={(e) => setAuditQuery((q) => ({ ...q, severity: e.target.value }))}
              className="rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-mist-100"
            >
              <option value="">All severities</option>
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="critical">Critical</option>
            </select>
            <Button type="submit" size="sm" disabled={busy}>Search</Button>
          </form>
          {auditEvents.length === 0 ? (
            <EmptyState title="No audit events matched" description="Adjust your search filter or severity." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-ink-700 bg-ink-850 text-left text-[10px] uppercase text-mist-500">
                    <th className="px-4 py-2">When</th>
                    <th className="px-4 py-2">Action</th>
                    <th className="px-4 py-2">Entity</th>
                    <th className="px-4 py-2">Actor</th>
                    <th className="px-4 py-2">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-800">
                  {auditEvents.map((ev) => (
                    <tr key={ev.id}>
                      <td className="px-4 py-2.5 text-mist-400">{formatDate(ev.occurredAt)}</td>
                      <td className="px-4 py-2.5 font-mono text-mist-100">{ev.action}</td>
                      <td className="px-4 py-2.5 text-mist-300">{ev.entityType}</td>
                      <td className="px-4 py-2.5 text-mist-300">{ev.actor?.email || "System"}</td>
                      <td className="px-4 py-2.5 text-mist-400">{ev.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      ) : null}
    </div>
  );
}
