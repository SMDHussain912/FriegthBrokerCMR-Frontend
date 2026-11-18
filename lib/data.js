/**
 * Data access layer — public reads only.
 *
 * These functions do not require authentication and are safe to use in both
 * Server Components and Client Components. Authenticated reads live in
 * `data.server.js` because they import `next/headers`.
 *
 * Note on caching: `cacheComponents` is enabled, but this data is
 * compliance-relevant and changes whenever a broker verifies a policy, so it
 * is read at request time (`no-store`) rather than cached. The response is
 * still streamed into the static shell behind a Suspense boundary.
 */

import { apiFetch, ApiError } from "./api";

async function clientFetch(path, init) {
  const response = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init && init.headers ? init.headers : {}),
    },
    cache: "no-store",
  });
  const text = await response.text();
  let body = null;
  if (text) {
    try { body = JSON.parse(text); } catch { body = { raw: text }; }
  }
  if (!response.ok) {
    throw new ApiError(body?.error || `Request failed with status ${response.status}`, {
      status: response.status,
      code: body?.code,
      payload: body,
    });
  }
  return body;
}

export async function listUserCompanies() {
  const body = await clientFetch('/api/companies');
  return body?.companies ?? [];
}

export async function createCompany(payload) {
  const body = await clientFetch('/api/companies', { method: 'POST', body: JSON.stringify(payload) });
  return body;
}

export async function getCompany(companyId) {
  return clientFetch(`/api/companies/${encodeURIComponent(companyId)}`);
}

export async function updateCompany(companyId, payload) {
  return clientFetch(`/api/companies/${encodeURIComponent(companyId)}`, { method: 'PATCH', body: JSON.stringify(payload) });
}

export async function listCompanyMembers(companyId) {
  const body = await clientFetch(`/api/companies/${encodeURIComponent(companyId)}/members`);
  return body?.members ?? [];
}

export async function addCompanyMember(companyId, payload) {
  return clientFetch(`/api/companies/${encodeURIComponent(companyId)}/members`, { method: 'POST', body: JSON.stringify(payload) });
}

export async function updateCompanyMember(companyId, membershipId, payload) {
  return clientFetch(`/api/companies/${encodeURIComponent(companyId)}/members/${encodeURIComponent(membershipId)}`, { method: 'PATCH', body: JSON.stringify(payload) });
}

export async function removeCompanyMember(companyId, membershipId) {
  return clientFetch(`/api/companies/${encodeURIComponent(companyId)}/members/${encodeURIComponent(membershipId)}`, { method: 'DELETE' });
}

export async function listCompanyInvitations(companyId, { includeAll = false } = {}) {
  const qs = includeAll ? '?include=all' : '';
  const body = await clientFetch(`/api/companies/${encodeURIComponent(companyId)}/invitations${qs}`);
  return body?.invitations ?? [];
}

export async function createCompanyInvitation(companyId, payload) {
  return clientFetch(`/api/companies/${encodeURIComponent(companyId)}/invitations`, { method: 'POST', body: JSON.stringify(payload) });
}

export async function revokeCompanyInvitation(companyId, invitationId) {
  return clientFetch(`/api/companies/${encodeURIComponent(companyId)}/invitations/${encodeURIComponent(invitationId)}/revoke`, { method: 'POST' });
}

export async function acceptCompanyInvitation(token) {
  return clientFetch('/api/companies/invitations/accept', { method: 'POST', body: JSON.stringify({ token }) });
}

/**
 * Helper that attaches the session token if available.
 * Server Components can pass `token` from getSessionToken();
 * Client Components should omit the token for public reads.
 *
 * When token is provided, the backend will authenticate the user.
 * When token is omitted, the backend may return 401 on protected routes,
 * which calling code should handle gracefully.
 */

function apiFetchWithToken(path, options = {}) {
  const { token } = options;
  return apiFetch(path, options);
}

export async function listLoads({ status, equipmentType, page, limit } = {}, options = {}) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (equipmentType) params.set("equipmentType", equipmentType);
  if (page) params.set("page", page);
  if (limit) params.set("limit", limit);
  const query = params.toString();
  const body = await apiFetchWithToken(`/api/loads${query ? `?${query}` : ""}`, options);
  return body?.loads ?? [];
}

/** Same as `listLoads` but keeps the backend pagination metadata. */
export async function listLoadsPage(params = {}, options = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  });
  const query = search.toString();
  return apiFetchWithToken(`/api/loads${query ? `?${query}` : ""}`, options);
}

export async function getLoad(loadId, options = {}) {
  const body = await apiFetchWithToken(`/api/loads/${encodeURIComponent(loadId)}`, options);
  return body?.load ?? null;
}

export async function listCarriers({ query, status } = {}, options = {}) {
  const params = new URLSearchParams();
  if (query) params.set("query", query);
  if (status) params.set("status", status);
  const search = params.toString();
  const body = await apiFetchWithToken(`/api/carriers${search ? `?${search}` : ""}`, options);
  return body?.carriers ?? [];
}

/** Load-specific eligibility — the differentiator. */
export async function getLoadEligibility(loadId, carrierId, options = {}) {
  const body = await apiFetchWithToken(
    `/api/loads/${encodeURIComponent(loadId)}/eligibility/${encodeURIComponent(carrierId)}`,
    options
  );
  return body;
}

/* ------------------------------------------------------------------------- *
 * CRM + TMS (company-scoped) helpers.
 *
 * Every call goes through the Next.js BFF, which resolves the active company
 * from the server session cookie. The browser therefore never holds a company
 * identifier for these resources and cannot widen its own tenant scope.
 * ------------------------------------------------------------------------- */

const CRM_RESOURCES = {
  customers: "customers",
  contacts: "contacts",
  leads: "leads",
  opportunities: "opportunities",
  quotes: "quotes",
  rateAgreements: "rate-agreements",
};

function crmPath(resource, id) {
  const base = `/api/crm/${CRM_RESOURCES[resource] || resource}`;
  return id ? `${base}/${encodeURIComponent(id)}` : base;
}

export async function listCrm(resource, query) {
  const params = new URLSearchParams();
  Object.entries(query || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  });
  const search = params.toString();
  const body = await clientFetch(`${crmPath(resource)}${search ? `?${search}` : ""}`);
  return body ?? {};
}

export async function createCrmRecord(resource, payload) {
  return clientFetch(crmPath(resource), { method: "POST", body: JSON.stringify(payload) });
}

export async function updateCrmRecord(resource, id, payload) {
  return clientFetch(crmPath(resource, id), { method: "PATCH", body: JSON.stringify(payload) });
}

export async function deleteCrmRecord(resource, id) {
  return clientFetch(crmPath(resource, id), { method: "DELETE" });
}

export async function addCrmActivity(resource, id, payload) {
  const path =
    resource === "contacts"
      ? `/api/crm/contacts/${encodeURIComponent(id)}/communications`
      : `/api/crm/${CRM_RESOURCES[resource] || resource}/${encodeURIComponent(id)}/activities`;
  return clientFetch(path, { method: "POST", body: JSON.stringify(payload) });
}

export async function listStops(loadId) {
  const body = await clientFetch(`/api/tms/loads/${encodeURIComponent(loadId)}/stops`);
  return body?.stops ?? [];
}

export async function createStop(loadId, payload) {
  return clientFetch(`/api/tms/loads/${encodeURIComponent(loadId)}/stops`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateStop(stopId, payload) {
  return clientFetch(`/api/tms/stops/${encodeURIComponent(stopId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function setStopStatus(stopId, status, notes) {
  return clientFetch(`/api/tms/stops/${encodeURIComponent(stopId)}/status`, {
    method: "POST",
    body: JSON.stringify({ status, notes }),
  });
}

export async function deleteStop(stopId) {
  return clientFetch(`/api/tms/stops/${encodeURIComponent(stopId)}`, { method: "DELETE" });
}

export async function listLoadEvents(loadId) {
  const body = await clientFetch(`/api/tms/loads/${encodeURIComponent(loadId)}/events`);
  return body?.events ?? [];
}

export async function createLoadEvent(loadId, payload) {
  return clientFetch(`/api/tms/loads/${encodeURIComponent(loadId)}/events`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateLoadStatus(loadId, status, reason) {
  return clientFetch(`/api/tms/loads/${encodeURIComponent(loadId)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status, reason }),
  });
}

export async function listTenders(loadId) {
  const body = await clientFetch(`/api/tms/loads/${encodeURIComponent(loadId)}/tenders`);
  return body?.tenders ?? [];
}

export async function createTender(loadId, payload) {
  return clientFetch(`/api/tms/loads/${encodeURIComponent(loadId)}/tenders`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateTender(tenderId, status) {
  return clientFetch(`/api/tms/tenders/${encodeURIComponent(tenderId)}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function getLoadFinancials(loadId) {
  const body = await clientFetch(`/api/tms/loads/${encodeURIComponent(loadId)}/financials`);
  return body?.financials ?? null;
}

export async function updateLoadFinancials(loadId, payload) {
  return clientFetch(`/api/tms/loads/${encodeURIComponent(loadId)}/financials`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function getTmsDashboard() {
  const body = await clientFetch("/api/tms/dashboard");
  return body?.summary ?? null;
}

export async function getLoadReport(query) {
  const params = new URLSearchParams();
  Object.entries(query || {}).forEach(([key, value]) => {
    if (value) params.set(key, String(value));
  });
  const search = params.toString();
  return clientFetch(`/api/tms/reports/loads${search ? `?${search}` : ""}`);
}

export async function listTmsActivity() {
  const body = await clientFetch("/api/tms/activity");
  return body?.events ?? [];
}

/**
 * Evaluate a carrier against a specific load through the same-origin BFF.
 * The browser never calls the Express API directly.
 */
export async function getLoadEligibility(loadId, carrierId) {
  const response = await fetch(
    `/api/loads/${encodeURIComponent(loadId)}/eligibility/${encodeURIComponent(carrierId)}`,
    {
      headers: { Accept: "application/json" },
      cache: "no-store",
    }
  );

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.error || `Eligibility request failed with status ${response.status}`);
  }

  return body?.evaluation ?? null;
}

/** List loads through the backend API. Requires a session token. */
export async function listLoads(filters = {}, options = {}) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.equipmentType) params.set("equipmentType", filters.equipmentType);
  const suffix = params.toString() ? `?${params.toString()}` : "";
  const body = await apiFetchWithToken(`/api/loads${suffix}`, options);
  return body?.loads ?? [];
}

/** List carriers through the backend API; demo mode allows public listing. */
export async function listCarriers(filters = {}, options = {}) {
  const params = new URLSearchParams();
  if (filters.query) params.set("query", filters.query);
  if (filters.status) params.set("status", filters.status);
  const suffix = params.toString() ? `?${params.toString()}` : "";
  const body = await apiFetchWithToken(`/api/carriers${suffix}`, options);
  return body?.carriers ?? [];
}
