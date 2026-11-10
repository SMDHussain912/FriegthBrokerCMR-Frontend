/**
 * Server-only data access — authenticated reads.
 *
 * These functions attach the session token and can only be used in Server
 * Components or API routes. They import `next/headers` which is not
 * available in the browser.
 */

import { apiFetch, ApiError } from "./api";
import { getSessionToken } from "./session";
import { getCarrierContext } from "./carrier-context.server";

async function authFetch(path, init) {
  const token = await getSessionToken();
  return apiFetch(path, { token, init });
}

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

/** Active (not latest-attempt) audit snapshot for a load. */
export async function getLoadAssignment(loadId) {
  const body = await authFetch(`/api/loads/${encodeURIComponent(loadId)}/assignment`);
  return body ?? null;
}

/** Create a new load (authenticated). Status always defaults to POSTED. */
export async function createLoad(loadData) {
  const body = await authFetch("/api/loads", {
    init: {
      method: "POST",
      body: JSON.stringify(loadData),
    },
  });
  return body?.load ?? null;
}

/** Accept / assign a carrier to a POSTED load (authenticated). */
export async function assignCarrierToLoad({
  loadId,
  carrierId,
  actorRole,
  overrideReason,
}) {
  const body = await authFetch(
    `/api/loads/${encodeURIComponent(loadId)}/assign`,
    {
      init: {
        method: "POST",
        body: JSON.stringify({ carrierId, actorRole, overrideReason }),
      },
    }
  );
  return body;
}

/** Fetch one load for the server-rendered load detail page. */
export async function getLoad(loadId) {
  const body = await authFetch(`/api/loads/${encodeURIComponent(loadId)}`);
  return body?.load ?? null;
}
