"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Panel, Button, Alert, Badge } from "@/components/ui";
import {
  listUserCompanies,
  createCompany,
  listCompanyMembers,
  updateCompanyMember,
  removeCompanyMember,
  listCompanyInvitations,
  createCompanyInvitation,
  revokeCompanyInvitation,
  acceptCompanyInvitation,
} from "@/lib/data";

const ROLES = {
  brokerage: ["broker_owner", "broker_admin", "broker", "operations_manager", "compliance_officer", "finance", "viewer"],
  carrier: ["carrier_owner", "carrier_admin", "dispatcher", "driver", "viewer"],
  platform: ["platform_admin", "platform_support", "viewer"],
};

function fmtDate(value) {
  if (!value) return "—";
  try { return new Date(value).toLocaleString(); } catch { return String(value); }
}

export default function CompaniesPage() {
  const router = useRouter();
  const [companies, setCompanies] = useState([]);
  const [activeCompanyId, setActiveCompanyId] = useState("");
  const [demoMode, setDemoMode] = useState(false);
  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [newCompany, setNewCompany] = useState({ name: "", type: "brokerage" });
  const [invite, setInvite] = useState({ email: "", role: "broker", expiresInDays: 7 });
  const [acceptToken, setAcceptToken] = useState("");
  const [lastToken, setLastToken] = useState("");

  const activeCompany = useMemo(() => companies.find((c) => String(c.id) === String(activeCompanyId)) || null, [companies, activeCompanyId]);
  const allowedRoles = ROLES[activeCompany?.type] || ROLES.brokerage;
  const managementReady = Boolean(activeCompanyId) && !demoMode;

  const loadContext = useCallback(async () => {
    const res = await fetch("/api/companies/active", { cache: "no-store" });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      setActiveCompanyId(body.companyId || "");
      setDemoMode(Boolean(body.demoMode));
    }
  }, []);

  const loadCompanies = useCallback(async () => {
    const list = await listUserCompanies();
    setCompanies(list);
  }, []);

  const loadManagement = useCallback(async (companyId) => {
    if (!companyId || demoMode) return { members: [], invitations: [] };
    const [m, i] = await Promise.all([
      listCompanyMembers(companyId),
      listCompanyInvitations(companyId, { includeAll: true }),
    ]);
    return { members: m, invitations: i };
  }, [demoMode]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await loadContext();
        await loadCompanies();
      } catch (e) {
        if (active) setError(e?.message || "Failed to load company data.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [loadContext, loadCompanies]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!activeCompanyId || demoMode) {
        if (active) { setMembers([]); setInvitations([]); }
        return;
      }
      try {
        const data = await loadManagement(activeCompanyId);
        if (active) { setMembers(data.members); setInvitations(data.invitations); }
      } catch (e) {
        if (active) setError(e?.message || "Failed to load members/invitations.");
      }
    })();
    return () => { active = false; };
  }, [activeCompanyId, demoMode, loadManagement]);

  const effectiveInviteRole = allowedRoles.includes(invite.role) ? invite.role : (allowedRoles[0] || "viewer");

  const run = async (fn, successMsg) => {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await fn();
      if (successMsg) setNotice(successMsg);
      return result;
    } catch (e) {
      setError(e?.message || "Request failed.");
      throw e;
    } finally {
      setBusy(false);
    }
  };

  const onSelectActive = async (companyId) => {
    await run(async () => {
      const res = await fetch("/api/companies/active", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId })
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not set active company.");
      setActiveCompanyId(body.companyId || companyId);
      setDemoMode(false);
      await loadManagement(companyId);
    }, "Active company updated.");
  };

  const onCreateCompany = async (e) => {
    e.preventDefault();
    await run(async () => {
      await createCompany({ name: newCompany.name, type: newCompany.type });
      setNewCompany({ name: "", type: "brokerage" });
      await loadCompanies();
    }, "Company created. Select it as active to manage members and invitations.");
  };

  const onInvite = async (e) => {
    e.preventDefault();
    if (!managementReady) return setError("Select this company as the active (non-demo) context to manage invitations.");
    const result = await run(async () => {
      const r = await createCompanyInvitation(activeCompanyId, { ...invite, role: effectiveInviteRole });
      const data = await loadManagement(activeCompanyId);
      setMembers(data.members); setInvitations(data.invitations);
      return r;
    }, "Invitation created.");
    if (result?.token) setLastToken(result.token);
    setInvite((s) => ({ ...s, email: "" }));
  };

  const onRevoke = async (invitationId) => {
    await run(async () => {
      await revokeCompanyInvitation(activeCompanyId, invitationId);
      await loadManagement(activeCompanyId);
    }, "Invitation revoked.");
  };

  const onRoleChange = async (membershipId, role) => {
    await run(async () => {
      await updateCompanyMember(activeCompanyId, membershipId, { role });
      await loadManagement(activeCompanyId);
    }, "Member role updated.");
  };

  const onRemove = async (membershipId) => {
    await run(async () => {
      await removeCompanyMember(activeCompanyId, membershipId);
      await loadManagement(activeCompanyId);
    }, "Member removed.");
  };

  const onAccept = async (e) => {
    e.preventDefault();
    await run(async () => {
      await acceptCompanyInvitation(acceptToken.trim());
      setAcceptToken("");
      await loadCompanies();
    }, "Invitation accepted. Select the company as active if needed.");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-mist-50">Companies & Members</h1>
        <p className="mt-1 text-sm text-mist-400">Manage company membership and invitations through secured BFF routes. Member/invitation management requires the selected company to be your active (non-demo) context.</p>
      </div>

      {error ? <Alert type="error">{error}</Alert> : null}
      {notice ? <Alert type="success">{notice}</Alert> : null}
      {demoMode ? <Alert type="warning">Demo mode is active. Company/member/invitation management is disabled in demo mode; switch to an active company context.</Alert> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel className="space-y-4">
          <h2 className="text-lg font-medium text-mist-100">Your companies</h2>
          {loading ? <p className="text-sm text-mist-500">Loading…</p> : null}
          {!loading && companies.length === 0 ? <p className="text-sm text-mist-500">No companies found for this account.</p> : null}
          <div className="space-y-2">
            {companies.map((c) => {
              const active = String(c.id) === String(activeCompanyId) && !demoMode;
              return (
                <div key={c.id} className={`rounded-lg border p-3 ${active ? 'border-brand-500/50 bg-brand-500/5' : 'border-ink-700 bg-ink-900/40'}`}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-mist-100">{c.name} {active ? <Badge variant="info">active</Badge> : null}</div>
                      <div className="text-xs text-mist-500">{c.type} · {c.status || 'active'} · <span className="font-mono">{c.id}</span></div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" disabled={busy} onClick={() => onSelectActive(c.id)}>Set active</Button>
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => { navigator.clipboard?.writeText(c.id); setNotice('Company ID copied.'); }}>Copy ID</Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel className="space-y-4">
          <h2 className="text-lg font-medium text-mist-100">Create company</h2>
          <form onSubmit={onCreateCompany} className="space-y-3">
            <label className="block text-sm text-mist-300">Name
              <input className="mt-1 w-full rounded-md border border-ink-700 bg-ink-950 px-3 py-2 text-sm" value={newCompany.name} onChange={(e) => setNewCompany((s) => ({ ...s, name: e.target.value }))} required />
            </label>
            <label className="block text-sm text-mist-300">Type
              <select className="mt-1 w-full rounded-md border border-ink-700 bg-ink-950 px-3 py-2 text-sm" value={newCompany.type} onChange={(e) => setNewCompany((s) => ({ ...s, type: e.target.value }))}>
                <option value="brokerage">Brokerage</option>
                <option value="carrier">Carrier</option>
                <option value="platform">Platform</option>
              </select>
            </label>
            <Button type="submit" disabled={busy}>Create company</Button>
          </form>
          <hr className="border-ink-800" />
          <h2 className="text-lg font-medium text-mist-100">Accept invitation</h2>
          <form onSubmit={onAccept} className="space-y-3">
            <label className="block text-sm text-mist-300">Invitation token
              <input className="mt-1 w-full rounded-md border border-ink-700 bg-ink-950 px-3 py-2 text-sm font-mono" value={acceptToken} onChange={(e) => setAcceptToken(e.target.value)} placeholder="Paste token received from inviter" required />
            </label>
            <Button type="submit" disabled={busy}>Accept invitation</Button>
          </form>
        </Panel>
      </div>

      <Panel className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium text-mist-100">Members {activeCompany ? <span className="text-mist-500">· {activeCompany.name}</span> : null}</h2>
          {managementReady ? <Badge variant="success">management enabled</Badge> : <Badge variant="warning">set active company to manage</Badge>}
        </div>
        {!managementReady ? <p className="text-sm text-mist-500">Select the company as active (non-demo) to view and manage members.</p> : null}
        {managementReady && members.length === 0 ? <p className="text-sm text-mist-500">No active members found.</p> : null}
        {managementReady && members.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-mist-500 border-b border-ink-800"><th className="py-2 pr-3">User</th><th className="py-2 pr-3">Role</th><th className="py-2 pr-3">Joined</th><th className="py-2">Actions</th></tr></thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id} className="border-b border-ink-900">
                    <td className="py-2 pr-3"><div className="text-mist-100">{m.name || '—'}</div><div className="text-xs text-mist-500">{m.email || m.userId}</div></td>
                    <td className="py-2 pr-3">
                      <select className="rounded-md border border-ink-700 bg-ink-950 px-2 py-1 text-sm" value={m.role} disabled={busy} onChange={(e) => onRoleChange(m.id, e.target.value)}>
                        {allowedRoles.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </td>
                    <td className="py-2 pr-3 text-mist-400">{fmtDate(m.joinedAt)}</td>
                    <td className="py-2"><Button size="sm" variant="danger" disabled={busy} onClick={() => onRemove(m.id)}>Remove</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>

      <Panel className="space-y-4">
        <h2 className="text-lg font-medium text-mist-100">Invitations</h2>
        {!managementReady ? <p className="text-sm text-mist-500">Select the company as active (non-demo) to create, list, and revoke invitations.</p> : null}
        {managementReady ? (
          <form onSubmit={onInvite} className="grid gap-3 md:grid-cols-4 items-end">
            <label className="block text-sm text-mist-300 md:col-span-2">Email
              <input type="email" className="mt-1 w-full rounded-md border border-ink-700 bg-ink-950 px-3 py-2 text-sm" value={invite.email} onChange={(e) => setInvite((s) => ({ ...s, email: e.target.value }))} required />
            </label>
            <label className="block text-sm text-mist-300">Role
              <select className="mt-1 w-full rounded-md border border-ink-700 bg-ink-950 px-3 py-2 text-sm" value={effectiveInviteRole} onChange={(e) => setInvite((s) => ({ ...s, role: e.target.value }))}>
                {allowedRoles.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
            <label className="block text-sm text-mist-300">Expires (days)
              <input type="number" min={1} max={30} className="mt-1 w-full rounded-md border border-ink-700 bg-ink-950 px-3 py-2 text-sm" value={invite.expiresInDays} onChange={(e) => setInvite((s) => ({ ...s, expiresInDays: Number(e.target.value) }))} />
            </label>
            <div className="md:col-span-4"><Button type="submit" disabled={busy}>Create invitation</Button></div>
          </form>
        ) : null}
        {lastToken ? (
          <Alert type="info">Invitation token (shown once): <code className="break-all font-mono">{lastToken}</code>. Share securely; it is not stored in plaintext or returned again.</Alert>
        ) : null}
        {managementReady && invitations.length === 0 ? <p className="text-sm text-mist-500">No invitations yet.</p> : null}
        {managementReady && invitations.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-mist-500 border-b border-ink-800"><th className="py-2 pr-3">Email</th><th className="py-2 pr-3">Role</th><th className="py-2 pr-3">Status</th><th className="py-2 pr-3">Expires</th><th className="py-2">Actions</th></tr></thead>
              <tbody>
                {invitations.map((inv) => (
                  <tr key={inv.id} className="border-b border-ink-900">
                    <td className="py-2 pr-3 text-mist-100">{inv.email}</td>
                    <td className="py-2 pr-3 text-mist-300">{inv.role}</td>
                    <td className="py-2 pr-3"><Badge variant={inv.status === 'pending' ? 'info' : inv.status === 'accepted' ? 'success' : inv.status === 'expired' ? 'warning' : 'muted'}>{inv.status}</Badge></td>
                    <td className="py-2 pr-3 text-mist-400">{fmtDate(inv.expiresAt)}</td>
                    <td className="py-2">{inv.status === 'pending' ? <Button size="sm" variant="secondary" disabled={busy} onClick={() => onRevoke(inv.id)}>Revoke</Button> : <span className="text-mist-600">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
