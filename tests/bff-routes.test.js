import { describe, it, expect, vi, beforeEach } from "vitest";

// The BFF routes call the backend through `apiFetch` and read the session
// cookie through `getSessionToken`. Both are mocked so the tests assert the
// BFF's own contract — status codes, query forwarding, error mapping —
// without needing a running backend or a real cookie jar.
const apiFetch = vi.fn();
const csrf = vi.fn(async () => true);
const getSessionToken = vi.fn();
const getActiveCompanyId = vi.fn();
const isDemoModeEnabled = vi.fn();
const setActiveCompanyId = vi.fn();
const setDemoModeEnabled = vi.fn();
const clearCompanyContext = vi.fn();

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    apiFetch: (...args) => apiFetch(...args),
  };
});

vi.mock("@/lib/session", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    validateCSRFToken: (...args) => csrf(...args),
    getSessionToken: (...args) => getSessionToken(...args),
    getActiveCompanyId: (...args) => getActiveCompanyId(...args),
    isDemoModeEnabled: (...args) => isDemoModeEnabled(...args),
    setActiveCompanyId: (...args) => setActiveCompanyId(...args),
    setDemoModeEnabled: (...args) => setDemoModeEnabled(...args),
    clearCompanyContext: (...args) => clearCompanyContext(...args),
  };
});

const { GET: getCarriers, POST: createCarrier } = await import("@/app/api/carriers/route");
const { GET: getCarrier } = await import("@/app/api/carriers/[id]/route");
const { PATCH: updateCarrier } = await import("@/app/api/carriers/[id]/route");
const { PATCH: archiveCarrier } = await import("@/app/api/carriers/[id]/archive/route");
const { GET: getCarrierVet } = await import("@/app/api/carriers/[id]/vet/route");
const { PATCH: verifyCarrierPolicy } = await import("@/app/api/carriers/[id]/policies/[policyId]/verify/route");
const { GET: getActiveCompany, POST: setActiveCompany, DELETE: clearActiveCompany } = await import("@/app/api/companies/active/route");
const { GET: getLoads } = await import("@/app/api/loads/route");
const { GET: getSession } = await import("@/app/api/auth/me/route");

const request = (url, init) => new Request(url, init);

describe("BFF GET /api/carriers", () => {
  beforeEach(() => {
    apiFetch.mockReset();
    getSessionToken.mockReset();
    getActiveCompanyId.mockReset();
    isDemoModeEnabled.mockReset();
    setActiveCompanyId.mockReset();
    setDemoModeEnabled.mockReset();
    clearCompanyContext.mockReset();
    getSessionToken.mockResolvedValue("token-abc");
    getActiveCompanyId.mockResolvedValue("a".repeat(24));
    isDemoModeEnabled.mockResolvedValue(false);
  });

  it("returns the carrier list with a 200", async () => {
    apiFetch.mockResolvedValue({ success: true, count: 1, carriers: [{ _id: "c1" }] });

    const response = await getCarriers(request("http://localhost:3000/api/carriers"));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.carriers).toHaveLength(1);
  });

  it("regression: this route used to 404 because it did not exist", async () => {
    apiFetch.mockResolvedValue({ success: true, count: 0, carriers: [] });

    const response = await getCarriers(request("http://localhost:3000/api/carriers"));

    // The route must be reachable and must not answer 404.
    expect(response.status).not.toBe(404);
    expect(response.status).toBe(200);
  });

  it("forwards the query and status filters to the backend", async () => {
    apiFetch.mockResolvedValue({ success: true, count: 0, carriers: [] });

    await getCarriers(request("http://localhost:3000/api/carriers?query=swift&status=pass", {
      headers: { "X-Company-Id": "b".repeat(24) },
    }));

    expect(apiFetch).toHaveBeenCalledWith(
      "/api/carriers?query=swift&status=pass",
      expect.objectContaining({ token: "token-abc", companyId: "a".repeat(24) })
    );
  });

  it("forwards supported filters, pagination, and sort options", async () => {
    apiFetch.mockResolvedValue({ success: true, carriers: [] });
    await getCarriers(request("http://localhost:3000/api/carriers?authorityStatus=ACTIVE&overallStatus=PASS&safetyRating=SATISFACTORY&page=2&limit=10&sortBy=createdAt&sortOrder=desc"));
    expect(apiFetch).toHaveBeenCalledWith(
      "/api/carriers?authorityStatus=ACTIVE&overallStatus=PASS&safetyRating=SATISFACTORY&page=2&limit=10&sortBy=createdAt&sortOrder=desc",
      expect.objectContaining({ companyId: "a".repeat(24) })
    );
  });

  it("creates a carrier through the backend with active company context", async () => {
    apiFetch.mockResolvedValue({ success: true, carrier: { _id: "c1" } });
    const body = { dotNumber: "123", mcNumber: "MC-123", legalName: "New" };
    const response = await createCarrier(new Request("http://localhost:3000/api/carriers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }));
    expect(response.status).toBe(201);
    expect(apiFetch).toHaveBeenCalledWith("/api/carriers", expect.objectContaining({
      token: "token-abc",
      companyId: "a".repeat(24),
      init: { method: "POST", body: JSON.stringify(body) },
    }));
  });

  it("rejects carrier creation when active company context is missing", async () => {
    getActiveCompanyId.mockResolvedValue(null);
    const response = await createCarrier(new Request("http://localhost:3000/api/carriers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dotNumber: "123", mcNumber: "MC-123", legalName: "New" }),
    }));
    const body = await response.json();
    expect(response.status).toBe(403);
    expect(body.code).toBe("ACTIVE_COMPANY_REQUIRED");
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("rejects malformed create bodies without forwarding", async () => {
    const response = await createCarrier(new Request("http://localhost:3000/api/carriers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not-json",
    }));
    expect(response.status).toBe(400);
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("drops query parameters the backend does not understand", async () => {
    apiFetch.mockResolvedValue({ success: true, count: 0, carriers: [] });

    await getCarriers(request("http://localhost:3000/api/carriers?injected=1"));

    expect(apiFetch).toHaveBeenCalledWith("/api/carriers", expect.anything());
  });

  it("attaches the session token when one is present", async () => {
    getSessionToken.mockResolvedValue("token-abc");
    apiFetch.mockResolvedValue({ success: true, count: 0, carriers: [] });

    await getCarriers(request("http://localhost:3000/api/carriers"));

    expect(apiFetch).toHaveBeenCalledWith(
      "/api/carriers",
      expect.objectContaining({ token: "token-abc" })
    );
  });

  it("rejects missing active company instead of falling back to production or demo data", async () => {
    getActiveCompanyId.mockResolvedValue(null);
    getSessionToken.mockResolvedValue("token-abc");
    apiFetch.mockResolvedValue({ success: true, carriers: [] });

    const response = await getCarriers(request("http://localhost:3000/api/carriers"));
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.code).toBe("ACTIVE_COMPANY_REQUIRED");
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("forwards demo mode separately from company context", async () => {
    getActiveCompanyId.mockResolvedValue(null);
    getSessionToken.mockResolvedValue(null);
    isDemoModeEnabled.mockResolvedValue(true);
    apiFetch.mockResolvedValue({ success: true, carriers: [] });

    await getCarriers(request("http://localhost:3000/api/carriers"));

    expect(apiFetch).toHaveBeenCalledWith("/api/carriers", {
      token: null,
      companyId: null,
      demoMode: true,
      init: undefined,
    });
  });

  it("maps a backend error onto the same status code", async () => {
    const { ApiError } = await import("@/lib/api");
    apiFetch.mockRejectedValue(new ApiError("Backend exploded", { status: 503 }));

    const response = await getCarriers(request("http://localhost:3000/api/carriers"));

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.error).toBe("Backend exploded");
  });

  it("returns 500 for a non-API error", async () => {
    apiFetch.mockRejectedValue(new Error("boom"));

    const response = await getCarriers(request("http://localhost:3000/api/carriers"));

    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.success).toBe(false);
  });
});

describe("BFF carrier detail, vetting, and policy verification", () => {
  beforeEach(() => {
    apiFetch.mockReset();
    getSessionToken.mockReset();
    getActiveCompanyId.mockReset();
    isDemoModeEnabled.mockReset();
    getSessionToken.mockResolvedValue("token-abc");
    getActiveCompanyId.mockResolvedValue("a".repeat(24));
    isDemoModeEnabled.mockResolvedValue(false);
  });

  it("forwards carrier detail with the active company from the server cookie", async () => {
    apiFetch.mockResolvedValue({ success: true, carrier: { _id: "c1" } });
    const response = await getCarrier(request("http://localhost:3000/api/carriers/c1"), {
      params: Promise.resolve({ id: "c1" }),
    });

    expect(response.status).toBe(200);
    expect(apiFetch).toHaveBeenCalledWith("/api/carriers/c1", expect.objectContaining({
      token: "token-abc",
      companyId: "a".repeat(24),
    }));
  });

  it("forwards an update with server-held context", async () => {
    apiFetch.mockResolvedValue({ success: true, carrier: { _id: "c1" } });
    const body = { legalName: "Updated" };
    await updateCarrier(new Request("http://localhost:3000/api/carriers/c1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }), { params: Promise.resolve({ id: "c1" }) });
    expect(apiFetch).toHaveBeenCalledWith("/api/carriers/c1", expect.objectContaining({
      companyId: "a".repeat(24),
      init: { method: "PATCH", body: JSON.stringify(body) },
    }));
  });

  it("forwards archive requests to the archive endpoint", async () => {
    apiFetch.mockResolvedValue({ success: true, carrier: { isArchived: true } });
    const body = { reason: "Duplicate" };
    await archiveCarrier(new Request("http://localhost:3000/api/carriers/c1/archive", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }), { params: Promise.resolve({ id: "c1" }) });
    expect(apiFetch).toHaveBeenCalledWith("/api/carriers/c1/archive", expect.objectContaining({
      companyId: "a".repeat(24),
      init: { method: "PATCH", body: JSON.stringify(body) },
    }));
  });

  it("denies carrier detail when no active company or demo context is selected", async () => {
    getActiveCompanyId.mockResolvedValue(null);
    apiFetch.mockResolvedValue({ success: true, carrier: {} });
    const response = await getCarrier(request("http://localhost:3000/api/carriers/c1"), {
      params: Promise.resolve({ id: "c1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.code).toBe("ACTIVE_COMPANY_REQUIRED");
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("forwards vetting using the same verified company context", async () => {
    apiFetch.mockResolvedValue({ success: true, evaluation: {} });
    await getCarrierVet(request("http://localhost:3000/api/carriers/c1/vet"), {
      params: Promise.resolve({ id: "c1" }),
    });

    expect(apiFetch).toHaveBeenCalledWith("/api/carriers/c1/vet", expect.objectContaining({
      companyId: "a".repeat(24),
    }));
  });

  it("forwards policy verification with server-held auth and company context", async () => {
    apiFetch.mockResolvedValue({ success: true, policy: {} });
    await verifyCarrierPolicy(new Request("http://localhost:3000/api/carriers/c1/policies/p1/verify", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "VERIFIED" }),
    }), { params: Promise.resolve({ id: "c1", policyId: "p1" }) });

    expect(apiFetch).toHaveBeenCalledWith(
      "/api/carriers/c1/policies/p1/verify",
      expect.objectContaining({
        token: "token-abc",
        companyId: "a".repeat(24),
        init: { method: "PATCH", body: JSON.stringify({ status: "VERIFIED" }) },
      })
    );
  });

  it("denies policy verification when active context is missing", async () => {
    getActiveCompanyId.mockResolvedValue(null);
    const response = await verifyCarrierPolicy(new Request("http://localhost:3000/api/carriers/c1/policies/p1/verify", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "VERIFIED" }),
    }), { params: Promise.resolve({ id: "c1", policyId: "p1" }) });
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.code).toBe("ACTIVE_COMPANY_REQUIRED");
    expect(apiFetch).not.toHaveBeenCalled();
  });
});

describe("BFF active company selection", () => {
  beforeEach(() => {
    apiFetch.mockReset();
    getSessionToken.mockReset();
    setActiveCompanyId.mockReset();
    setDemoModeEnabled.mockReset();
    clearCompanyContext.mockReset();
    getSessionToken.mockResolvedValue("token-abc");
  });

  it("stores a company only after backend membership validation succeeds", async () => {
    const companyId = "a".repeat(24);
    apiFetch.mockResolvedValue({ success: true, carriers: [] });
    const response = await setActiveCompany(new Request("http://localhost:3000/api/companies/active", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId }),
    }));

    expect(response.status).toBe(200);
    expect(apiFetch).toHaveBeenCalledWith(
      "/api/carriers?limit=1",
      { token: "token-abc", companyId }
    );
    expect(setActiveCompanyId).toHaveBeenCalledWith(companyId);
  });

  it("does not store a company when backend membership validation fails", async () => {
    const { ApiError } = await import("@/lib/api");
    apiFetch.mockRejectedValue(new ApiError("Not a member", { status: 403, code: "NOT_A_MEMBER" }));
    const response = await setActiveCompany(new Request("http://localhost:3000/api/companies/active", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId: "a".repeat(24) }),
    }));

    expect(response.status).toBe(403);
    expect(setActiveCompanyId).not.toHaveBeenCalled();
  });

  it("rejects malformed company IDs without calling the backend", async () => {
    const response = await setActiveCompany(new Request("http://localhost:3000/api/companies/active", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId: "not-an-id" }),
    }));

    expect(response.status).toBe(400);
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("makes demo mode an explicit separate selection", async () => {
    const response = await setActiveCompany(new Request("http://localhost:3000/api/companies/active", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ demoMode: true }),
    }));

    expect(response.status).toBe(200);
    expect(setDemoModeEnabled).toHaveBeenCalledOnce();
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("reports the server-side active company selection", async () => {
    getActiveCompanyId.mockResolvedValue("a".repeat(24));
    isDemoModeEnabled.mockResolvedValue(false);
    apiFetch.mockResolvedValue({ capabilities: { canCreate: false, canManage: false } });
    const response = await getActiveCompany();
    expect(await response.json()).toEqual({
      success: true,
      companyId: "a".repeat(24),
      demoMode: false,
      capabilities: { canCreate: false, canManage: false },
    });
    expect(apiFetch).toHaveBeenCalledWith("/api/carriers/context", {
      token: "token-abc",
      companyId: "a".repeat(24),
      demoMode: false,
    });
  });

  it("clears company and demo selection", async () => {
    const response = await clearActiveCompany();
    expect(response.status).toBe(200);
    expect(clearCompanyContext).toHaveBeenCalledOnce();
  });
});

describe("BFF GET /api/loads", () => {
  beforeEach(() => {
    apiFetch.mockReset();
    getSessionToken.mockReset();
    getSessionToken.mockResolvedValue(null);
  });

  it("returns the load list with a 200", async () => {
    apiFetch.mockResolvedValue({ success: true, count: 1, loads: [{ _id: "l1" }] });

    const response = await getLoads(request("http://localhost:3000/api/loads"));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.loads).toHaveLength(1);
  });

  it("regression: this route used to 405 because only POST was exported", async () => {
    apiFetch.mockResolvedValue({ success: true, count: 0, loads: [] });

    const response = await getLoads(request("http://localhost:3000/api/loads"));

    // The method must be allowed, and must not answer 405.
    expect(response.status).not.toBe(405);
    expect(response.status).toBe(200);
  });

  it("forwards the status and equipmentType filters to the backend", async () => {
    apiFetch.mockResolvedValue({ success: true, count: 0, loads: [] });

    await getLoads(request("http://localhost:3000/api/loads?status=POSTED&equipmentType=reefer"));

    expect(apiFetch).toHaveBeenCalledWith(
      "/api/loads?status=POSTED&equipmentType=reefer",
      expect.objectContaining({ token: null })
    );
  });

  it("drops query parameters the backend does not understand", async () => {
    apiFetch.mockResolvedValue({ success: true, count: 0, loads: [] });

    await getLoads(request("http://localhost:3000/api/loads?injected=1"));

    expect(apiFetch).toHaveBeenCalledWith("/api/loads", expect.anything());
  });

  it("maps a backend error onto the same status code", async () => {
    const { ApiError } = await import("@/lib/api");
    apiFetch.mockRejectedValue(new ApiError("Backend exploded", { status: 500 }));

    const response = await getLoads(request("http://localhost:3000/api/loads"));

    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.success).toBe(false);
  });
});

describe("BFF GET /api/auth/me", () => {
  beforeEach(() => {
    apiFetch.mockReset();
    getSessionToken.mockReset();
  });

  it("returns the session user with a 200", async () => {
    getSessionToken.mockResolvedValue("token-abc");
    apiFetch.mockResolvedValue({ success: true, user: { id: "u1", role: "broker" } });

    const response = await getSession(request("http://localhost:3000/api/auth/me"));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.user.role).toBe("broker");
  });

  it("regression: this route used to 404 because it did not exist", async () => {
    getSessionToken.mockResolvedValue("token-abc");
    apiFetch.mockResolvedValue({ success: true, user: { id: "u1", role: "broker" } });

    const response = await getSession(request("http://localhost:3000/api/auth/me"));

    expect(response.status).not.toBe(404);
    expect(response.status).toBe(200);
  });

  it("returns 401 when there is no session", async () => {
    getSessionToken.mockResolvedValue(null);

    const response = await getSession(request("http://localhost:3000/api/auth/me"));

    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.success).toBe(false);
  });

  it("returns 401 when the backend rejects the session token", async () => {
    const { ApiError } = await import("@/lib/api");
    getSessionToken.mockResolvedValue("expired-token");
    apiFetch.mockRejectedValue(new ApiError("Not authorized", { status: 401 }));

    const response = await getSession(request("http://localhost:3000/api/auth/me"));

    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.success).toBe(false);
  });

  it("forwards the session token to the backend", async () => {
    getSessionToken.mockResolvedValue("token-abc");
    apiFetch.mockResolvedValue({ success: true, user: { id: "u1" } });

    await getSession(request("http://localhost:3000/api/auth/me"));

    expect(apiFetch).toHaveBeenCalledWith(
      "/api/auth/me",
      expect.objectContaining({ token: "token-abc" })
    );
  });
});

const { GET: listCompanies, POST: createCompany } = await import("@/app/api/companies/route");
const { GET: getCompany, PATCH: patchCompany } = await import("@/app/api/companies/[companyId]/route");
const { GET: listMembers, POST: addMember } = await import("@/app/api/companies/[companyId]/members/route");
const { PATCH: updateMember, DELETE: removeMember } = await import("@/app/api/companies/[companyId]/members/[membershipId]/route");
const { GET: listInvitations, POST: createInvitation } = await import("@/app/api/companies/[companyId]/invitations/route");
const { POST: revokeInvitation } = await import("@/app/api/companies/[companyId]/invitations/[invitationId]/revoke/route");
const { GET: listAuditEvents } = await import("@/app/api/companies/[companyId]/audit-events/route");
const { POST: acceptInvitation } = await import("@/app/api/companies/invitations/accept/route");

const companyId = "a".repeat(24);
const otherCompanyId = "b".repeat(24);

describe("BFF company, member, invitation, and audit routes", () => {
  beforeEach(() => {
    apiFetch.mockReset();
    getSessionToken.mockReset();
    getActiveCompanyId.mockReset();
    isDemoModeEnabled.mockReset();
    getSessionToken.mockResolvedValue("token-abc");
    getActiveCompanyId.mockResolvedValue(companyId);
    isDemoModeEnabled.mockResolvedValue(false);
  });

  it("lists companies for authenticated user", async () => {
    apiFetch.mockResolvedValue({ success: true, companies: [{ id: companyId, name: "Co" }] });
    const res = await listCompanies();
    expect(res.status).toBe(200);
    expect(apiFetch).toHaveBeenCalledWith("/api/companies", { token: "token-abc" });
  });

  it("rejects company list without session", async () => {
    getSessionToken.mockResolvedValue(null);
    const res = await listCompanies();
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe("AUTH_REQUIRED");
  });

  it("creates a company via BFF", async () => {
    apiFetch.mockResolvedValue({ success: true, company: { id: companyId } });
    const res = await createCompany(new Request("http://localhost:3000/api/companies", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Acme", type: "brokerage" })
    }));
    expect(res.status).toBe(201);
    expect(apiFetch).toHaveBeenCalledWith("/api/companies", {
      token: "token-abc",
      init: { method: "POST", body: JSON.stringify({ name: "Acme", type: "brokerage" }) },
    });
  });

  it("enforces active company context match for member listing", async () => {
    getActiveCompanyId.mockResolvedValue(otherCompanyId);
    const res = await listMembers(request("http://localhost:3000/api/companies/x/members"), { params: Promise.resolve({ companyId }) });
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("COMPANY_CONTEXT_MISMATCH");
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("forwards member add with verified context", async () => {
    apiFetch.mockResolvedValue({ success: true, membership: {} });
    const body = { userId: "u1", role: "broker" };
    const res = await addMember(new Request("http://localhost:3000/api/companies/x/members", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
    }), { params: Promise.resolve({ companyId }) });
    expect(res.status).toBe(201);
    expect(apiFetch).toHaveBeenCalledWith(`/api/companies/${companyId}/members`, expect.objectContaining({
      token: "token-abc", companyId, init: { method: "POST", body: JSON.stringify(body) }
    }));
  });

  it("forwards member update and removal", async () => {
    apiFetch.mockResolvedValue({ success: true });
    await updateMember(new Request("http://localhost:3000/api/companies/x/members/m1", {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: "viewer" })
    }), { params: Promise.resolve({ companyId, membershipId: "m1" }) });
    expect(apiFetch).toHaveBeenNthCalledWith(1, `/api/companies/${companyId}/members/m1`, {
      token: "token-abc",
      companyId,
      demoMode: false,
      init: { method: "PATCH", body: JSON.stringify({ role: "viewer" }) },
    });

    apiFetch.mockResolvedValue({ success: true });
    await removeMember(request("http://localhost:3000/api/companies/x/members/m1"), { params: Promise.resolve({ companyId, membershipId: "m1" }) });
    expect(apiFetch).toHaveBeenNthCalledWith(2, `/api/companies/${companyId}/members/m1`, {
      token: "token-abc",
      companyId,
      demoMode: false,
      init: { method: "DELETE" },
    });
  });

  it("lists and creates invitations via company-scoped BFF", async () => {
    apiFetch.mockResolvedValue({ success: true, invitations: [] });
    await listInvitations(request(`http://localhost:3000/api/companies/${companyId}/invitations?include=all`), { params: Promise.resolve({ companyId }) });
    expect(apiFetch).toHaveBeenCalledWith(`/api/companies/${companyId}/invitations?include=all`, expect.objectContaining({ companyId }));

    apiFetch.mockResolvedValue({ success: true, invitation: {}, token: "raw" });
    const body = { email: "a@b.com", role: "broker" };
    const res = await createInvitation(new Request("http://localhost:3000/api/companies/x/invitations", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
    }), { params: Promise.resolve({ companyId }) });
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.token).toBe("raw");
  });

  it("revokes invitation and denies context mismatch", async () => {
    apiFetch.mockResolvedValue({ success: true, invitation: { status: "revoked" } });
    const res = await revokeInvitation(request("http://localhost:3000/api/companies/x/invitations/i1/revoke"), { params: Promise.resolve({ companyId, invitationId: "i1" }) });
    expect(res.status).toBe(200);
    expect(apiFetch).toHaveBeenCalledWith(`/api/companies/${companyId}/invitations/i1/revoke`, expect.objectContaining({ init: { method: "POST" } }));

    getActiveCompanyId.mockResolvedValue(otherCompanyId);
    const bad = await revokeInvitation(request("http://localhost:3000/api/companies/x/invitations/i1/revoke"), { params: Promise.resolve({ companyId, invitationId: "i1" }) });
    expect(bad.status).toBe(403);
  });

  it("lists audit events with tenant context and forwards query", async () => {
    apiFetch.mockResolvedValue({ success: true, events: [{ action: "INVITATION_CREATED" }] });
    const res = await listAuditEvents(request(`http://localhost:3000/api/companies/${companyId}/audit-events?limit=10&entityType=Invitation`), { params: Promise.resolve({ companyId }) });
    expect(res.status).toBe(200);
    expect(apiFetch).toHaveBeenCalledWith(`/api/companies/${companyId}/audit-events?limit=10&entityType=Invitation`, expect.objectContaining({ companyId }));
  });

  it("accepts invitation via authenticated BFF without company context", async () => {
    apiFetch.mockResolvedValue({ success: true, company: { id: companyId } });
    const res = await acceptInvitation(new Request("http://localhost:3000/api/companies/invitations/accept", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: "rawtok" })
    }));
    expect(res.status).toBe(200);
    expect(apiFetch).toHaveBeenCalledWith('/api/companies/invitations/accept', expect.objectContaining({
      token: "token-abc", init: { method: 'POST', body: JSON.stringify({ token: "rawtok" }) }
    }));
  });

  it("rejects invitation accept without session", async () => {
    getSessionToken.mockResolvedValue(null);
    const res = await acceptInvitation(new Request("http://localhost:3000/api/companies/invitations/accept", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: "x" })
    }));
    expect(res.status).toBe(401);
  });

  it("maps backend API errors for company management routes", async () => {
    const { ApiError } = await import("@/lib/api");
    apiFetch.mockRejectedValue(new ApiError("Forbidden", { status: 403, code: "FORBIDDEN_COMPANY_ROLE" }));
    const res = await listMembers(request("http://localhost:3000/api/companies/x/members"), { params: Promise.resolve({ companyId }) });
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("FORBIDDEN_COMPANY_ROLE");
  });
});

it("rejects carrier writes without CSRF before forwarding", async () => {
  for (const action of [createCarrier, updateCarrier, archiveCarrier, verifyCarrierPolicy]) {
    csrf.mockResolvedValueOnce(false);
    const response = await action(new Request("https://example.test/api/carriers"), { params: Promise.resolve({}) });
    expect(response.status).toBe(403);
    expect((await response.json()).code).toBe("CSRF_INVALID");
  }
});

describe("email verification", () => {
  it("confirms only the supplied token and exposes no credentials", async () => {
    const { POST } = await import("@/app/api/auth/verify-email/route");
    apiFetch.mockResolvedValueOnce({ success: true, accessToken: "private" });
    const res = await POST(request("http://localhost/api/auth/verify-email", {
      method: "POST", body: JSON.stringify({ token: " test-code ", role: "admin" }),
    }));
    expect(apiFetch).toHaveBeenLastCalledWith("/api/auth/email/verify/confirm", {
      init: { method: "POST", body: JSON.stringify({ token: "test-code" }) },
    });
    expect(await res.json()).toEqual({ success: true });
  });

  it("rejects missing tokens before calling the API", async () => {
    const { POST } = await import("@/app/api/auth/verify-email/route");
    const res = await POST(request("http://localhost/api/auth/verify-email", { method: "POST", body: "{}" }));
    expect(res.status).toBe(400);
  });
});
