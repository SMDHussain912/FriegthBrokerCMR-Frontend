/**
 * Server-only data access — authenticated reads.
 *
 * These functions attach the session token and verified active company/demo
 * context so the browser never controls tenant ownership.
 */

import { apiFetch, ApiError } from "./api";
import { getSessionToken } from "./session";
import { getCarrierContext } from "./carrier-context.server";

export async function getCurrentUser() {
  const token = await getSessionToken();
  if (!token) return null;
  try {
    const body = await apiFetch("/api/auth/me", { token });
    return body?.user ?? null;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export async function getCarrier(carrierId) {
  const context = await getCarrierContext();
  const body = await apiFetch(`/api/carriers/${encodeURIComponent(carrierId)}`, context);
  return body?.carrier ?? null;
}

/** Account-level vetting evaluation against the engine's global baseline. */
export async function getCarrierVetting(carrierId) {
  const context = await getCarrierContext();
  const body = await apiFetch(`/api/carriers/${encodeURIComponent(carrierId)}/vet`, context);
  return body?.evaluation ?? null;
}

export async function listCarriersServer({ query, status } = {}) {
  const params = new URLSearchParams();
  if (query) params.set("query", query);
  if (status) params.set("status", status);
  const suffix = params.toString() ? `?${params.toString()}` : "";
  const context = await getCarrierContext();
  const body = await apiFetch(`/api/carriers${suffix}`, context);
  return body?.carriers ?? [];
}

export async function getCarrierCapabilities() {
  const context = await getCarrierContext();
  const body = await apiFetch("/api/carriers/context", context);
  return {
    ...(body?.capabilities ?? { canCreate: false, canManage: false }),
    demoMode: Boolean(body?.demoMode),
    companyId: context.companyId || null,
  };
}

export async function listLoadsServer({ status, equipmentType, page, limit } = {}) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (equipmentType) params.set("equipmentType", equipmentType);
  if (page) params.set("page", page);
  if (limit) params.set("limit", limit);
  const suffix = params.toString() ? `?${params.toString()}` : "";
  const context = await getCarrierContext();
  const body = await apiFetch(`/api/loads${suffix}`, context);
  return { loads: body?.loads ?? [], pagination: body?.pagination ?? null, count: body?.count ?? 0 };
}

export async function getLoadServer(loadId) {
  const context = await getCarrierContext();
  const body = await apiFetch(`/api/loads/${encodeURIComponent(loadId)}`, context);
  return body?.load ?? null;
}

/** Active (not latest-attempt) audit snapshot for a load. */
export async function getLoadAssignment(loadId) {
  const context = await getCarrierContext();
  const body = await apiFetch(`/api/loads/${encodeURIComponent(loadId)}/assignment`, context);
  return body ?? null;
}

/** Create a new load in the verified active company context (ownership server-side). */
export async function createLoad(loadData) {
  const context = await getCarrierContext();
  const body = await apiFetch("/api/loads", {
    ...context,
    init: {
      method: "POST",
      body: JSON.stringify(loadData),
    },
  });
  return body?.load ?? null;
}

/** Accept / assign a carrier to a POSTED load (authenticated, tenant-scoped). */
export async function assignCarrierToLoad({
  loadId,
  carrierId,
  actorRole,
  overrideReason,
  allowOverride,
}) {
  const context = await getCarrierContext();
  const body = await apiFetch(
    `/api/loads/${encodeURIComponent(loadId)}/assign`,
    {
      ...context,
      init: {
        method: "POST",
        body: JSON.stringify({ carrierId, actorRole, overrideReason, allowOverride }),
      },
    }
  );
  return body;
}

<<<<<<< HEAD
/** Fetch one load for the server-rendered load detail page. */
export async function getLoad(loadId) {
  const body = await authFetch(`/api/loads/${encodeURIComponent(loadId)}`);
  return body?.load ?? null;
=======
/** Company-scoped TMS operational dashboard (loads, tenders, stops, revenue, margin). */
export async function getTmsDashboardServer() {
  const context = await getCarrierContext();
  const body = await apiFetch("/api/tms/dashboard", context);
  return body?.summary ?? null;
}

/** Company-scoped load report with margin totals. */
export async function getLoadReportServer(query = {}) {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value) params.set(key, String(value));
  });
  const suffix = params.toString() ? `?${params.toString()}` : "";
  const context = await getCarrierContext();
  const body = await apiFetch(`/api/tms/reports/loads${suffix}`, context);
  return body ?? { count: 0, totals: {}, loads: [] };
}

/** Stops for a load (appointments and freight details). */
export async function listStopsServer(loadId) {
  const context = await getCarrierContext();
  const body = await apiFetch(`/api/tms/loads/${encodeURIComponent(loadId)}/stops`, context);
  return body?.stops ?? [];
}

/** Activity history for a load (milestones, exceptions, financial and dispatch events). */
export async function listLoadEventsServer(loadId) {
  const context = await getCarrierContext();
  const body = await apiFetch(`/api/tms/loads/${encodeURIComponent(loadId)}/events`, context);
  return body?.events ?? [];
}

/** Open and historical tenders for a load. */
export async function listTendersServer(loadId) {
  const context = await getCarrierContext();
  const body = await apiFetch(`/api/tms/loads/${encodeURIComponent(loadId)}/tenders`, context);
  return body?.tenders ?? [];
}

/** Customer rate, carrier cost and computed margin for a load. */
export async function getLoadFinancialsServer(loadId) {
  const context = await getCarrierContext();
  const body = await apiFetch(`/api/tms/loads/${encodeURIComponent(loadId)}/financials`, context);
  return body?.financials ?? null;
}

/** Operational exception queue: loads needing dispatch attention. */
export async function listExceptionsServer() {
  const context = await getCarrierContext();
  const body = await apiFetch("/api/tms/exceptions", context);
  return body?.exceptions ?? [];
>>>>>>> 8d2721a (Improved some dashboard, added workspace and load oprations)
}
