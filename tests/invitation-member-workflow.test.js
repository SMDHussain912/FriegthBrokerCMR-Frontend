import { describe, it, expect, vi, beforeEach } from "vitest";

const apiFetch = vi.fn();
const getSessionToken = vi.fn();
const getActiveCompanyId = vi.fn();
const isDemoModeEnabled = vi.fn();

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, apiFetch: (...args) => apiFetch(...args) };
});

vi.mock("@/lib/session", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getSessionToken: (...args) => getSessionToken(...args),
    getActiveCompanyId: (...args) => getActiveCompanyId(...args),
    isDemoModeEnabled: (...args) => isDemoModeEnabled(...args),
  };
});

const { GET: listMembers, POST: addMember } = await import("@/app/api/companies/[companyId]/members/route");
const { PATCH: updateMember, DELETE: removeMember } = await import("@/app/api/companies/[companyId]/members/[membershipId]/route");
const { GET: listInvitations, POST: createInvitation } = await import("@/app/api/companies/[companyId]/invitations/route");
const { POST: revokeInvitation } = await import("@/app/api/companies/[companyId]/invitations/[invitationId]/revoke/route");
const { POST: acceptInvitation } = await import("@/app/api/companies/invitations/accept/route");
const companyId = "a".repeat(24);

describe("Invitation/member workflow (BFF end-to-end contract)", () => {
  beforeEach(() => {
    apiFetch.mockReset();
    getSessionToken.mockReset();
    getActiveCompanyId.mockReset();
    isDemoModeEnabled.mockReset();
    getSessionToken.mockResolvedValue("token-abc");
    getActiveCompanyId.mockResolvedValue(companyId);
    isDemoModeEnabled.mockResolvedValue(false);
  });

  it("supports create->list->revoke invitation flow with one-time token and status updates", async () => {
    apiFetch.mockResolvedValueOnce({ success: true, invitation: { id: "i1", email: "u@example.com", role: "broker", status: "pending" }, token: "raw-once" });
    const createRes = await createInvitation(new Request("http://localhost/api/companies/x/invitations", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "u@example.com", role: "broker", expiresInDays: 7 })
    }), { params: Promise.resolve({ companyId }) });
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    expect(created.token).toBe("raw-once");
    expect(created.invitation.status).toBe("pending");

    apiFetch.mockResolvedValueOnce({ success: true, invitations: [{ id: "i1", email: "u@example.com", status: "pending", expiresAt: "2030-01-01T00:00:00Z" }] });
    const listRes = await listInvitations(new Request("http://localhost/api/companies/x/invitations?include=all"), { params: Promise.resolve({ companyId }) });
    expect(listRes.status).toBe(200);
    const listed = await listRes.json();
    expect(listed.invitations[0].id).toBe("i1");

    apiFetch.mockResolvedValueOnce({ success: true, invitation: { id: "i1", status: "revoked" } });
    const revokeRes = await revokeInvitation(new Request("http://localhost/api/companies/x/invitations/i1/revoke"), { params: Promise.resolve({ companyId, invitationId: "i1" }) });
    expect(revokeRes.status).toBe(200);
    expect((await revokeRes.json()).invitation.status).toBe("revoked");
  });

  it("supports invitation acceptance and returns joined company context", async () => {
    apiFetch.mockResolvedValueOnce({ success: true, company: { id: companyId, name: "Acme" }, membership: { role: "broker" } });
    const res = await acceptInvitation(new Request("http://localhost/api/companies/invitations/accept", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: "raw-once" })
    }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.company.id).toBe(companyId);
    expect(apiFetch).toHaveBeenCalledWith('/api/companies/invitations/accept', expect.objectContaining({ token: "token-abc" }));
  });

  it("supports member add, role update, and removal workflow with tenant context", async () => {
    apiFetch.mockResolvedValueOnce({ success: true, membership: { id: "m1", role: "broker" } });
    const addRes = await addMember(new Request("http://localhost/api/companies/x/members", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "u1", role: "broker" })
    }), { params: Promise.resolve({ companyId }) });
    expect(addRes.status).toBe(201);

    apiFetch.mockResolvedValueOnce({ success: true, members: [{ id: "m1", role: "broker" }] });
    const listRes = await listMembers(new Request("http://localhost/api/companies/x/members"), { params: Promise.resolve({ companyId }) });
    expect((await listRes.json()).members[0].id).toBe("m1");

    apiFetch.mockResolvedValueOnce({ success: true, membership: { id: "m1", role: "operations_manager" } });
    const updRes = await updateMember(new Request("http://localhost/api/companies/x/members/m1", {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: "operations_manager" })
    }), { params: Promise.resolve({ companyId, membershipId: "m1" }) });
    expect(updRes.status).toBe(200);

    apiFetch.mockResolvedValueOnce({ success: true, message: "Member removed successfully" });
    const delRes = await removeMember(new Request("http://localhost/api/companies/x/members/m1"), { params: Promise.resolve({ companyId, membershipId: "m1" }) });
    expect(delRes.status).toBe(200);
  });
});
