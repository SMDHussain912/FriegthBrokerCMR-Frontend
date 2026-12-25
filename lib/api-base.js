/**
 * Browser-safe base fetch helper and ApiError class.
 * Server-only BFF routes and Server Components should import `@/lib/api`.
 */

// Never silently route production requests to the deployment's own localhost.
// Local development and test runs can still use the local API by default.
export const API_BASE_URL = (
  process.env.BACKEND_API_URL?.trim() ||
  (process.env.NODE_ENV === "production" ? "" : "http://localhost:5000")
).replace(/\/$/, "");

export function requireApiBaseUrl() {
  if (!API_BASE_URL) {
    throw new ApiError("Backend API URL is not configured.", {
      status: 503,
      code: "BACKEND_NOT_CONFIGURED",
    });
  }
  return API_BASE_URL;
}

export class ApiError extends Error {
  constructor(message, { status = 500, code, payload } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

export async function apiFetchBase(path, { token, companyId, demoMode = false, init = {} } = {}) {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (companyId) headers.set("X-Company-Id", companyId);
  if (demoMode) headers.set("X-Demo-Mode", "true");

  let response;
  try {
    response = await fetch(`${requireApiBaseUrl()}${path}`, {
      ...init,
      headers,
      cache: "no-store",
    });
  } catch (error) {
    throw new ApiError(
      "Cannot reach the FreightBrokerCMR API. The server may be starting up—please try again shortly.",
      { status: 503, code: "BACKEND_UNREACHABLE", payload: { cause: String(error) } }
    );
  }

  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = { raw: text };
    }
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
