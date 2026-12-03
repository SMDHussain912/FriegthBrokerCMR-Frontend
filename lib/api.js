/**
 * Typed access layer for the Express backend.
 *
 * Every server component and route handler goes through `apiFetch` so that:
 *  - the backend base URL is configured in exactly one place,
 *  - the session token is attached server-side (never exposed to the browser),
 *  - backend error envelopes are normalised into a single `ApiError` shape.
 */

const API_BASE_URL = (
  process.env.BACKEND_API_URL ??
  "http://localhost:5000"
).replace(/\/$/, "");

const DEFAULT_TIMEOUT_MS = 25_000;

export class ApiError extends Error {
  constructor(message, { status = 500, code, payload } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

export function extractRefreshTokenFromResponse(response) {
  if (!response?.headers) return null;
  const setCookies =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : response.headers.get("set-cookie")
        ? [response.headers.get("set-cookie")]
        : [];
  for (const raw of setCookies) {
    if (!raw) continue;
    const match = raw.match(/(?:^|,\s*)refreshToken=([^;]+)/);
    if (match && match[1]) {
      return decodeURIComponent(match[1]);
    }
  }
  return null;
}

async function getForwardedRequestMeta() {
  try {
    const { headers: nextHeaders } = await import("next/headers");
    const h = await nextHeaders();
    const userAgent = h.get("user-agent") || undefined;
    const forwardedFor = h.get("x-forwarded-for")?.split(",")[0]?.trim();
    const realIp = h.get("x-real-ip")?.trim();
    const clientIp = forwardedFor || realIp || undefined;
    return { userAgent, clientIp };
  } catch {
    return {};
  }
}

async function fetchWithTimeout(url, options, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener("abort", () => controller.abort(), { once: true });
  }
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (error) {
    const isTimeout = error?.name === "AbortError" || error?.name === "TimeoutError";
    throw new ApiError(
      isTimeout
        ? "The API server is waking up or took too long to respond. Please wait a few seconds and try again."
        : "Cannot reach the FreightBrokerCMR API. The server may be starting up—please try again shortly.",
      {
        status: 503,
        code: isTimeout ? "BACKEND_TIMEOUT" : "BACKEND_UNREACHABLE",
        payload: { cause: String(error) },
      }
    );
  } finally {
    clearTimeout(timer);
  }
}

async function attemptSessionRefresh(forwardMeta) {
  try {
    const session = await import("@/lib/session");
    const refreshToken = await session.getRefreshToken?.();
    if (!refreshToken) return null;

    const headers = new Headers({
      Accept: "application/json",
      "Content-Type": "application/json",
    });
    if (forwardMeta.userAgent) headers.set("User-Agent", forwardMeta.userAgent);
    if (forwardMeta.clientIp && process.env.BFF_PROXY_SECRET) {
      headers.set("X-Client-IP", forwardMeta.clientIp);
      headers.set("X-BFF-Proxy-Secret", process.env.BFF_PROXY_SECRET);
    }

    const res = await fetchWithTimeout(`${API_BASE_URL}/api/auth/refresh`, {
      method: "POST",
      headers,
      body: JSON.stringify({ refreshToken }),
    });

    if (!res.ok) {
      try {
        await session.clearSessionToken?.();
      } catch {
        // Read-only cookie context (e.g. Server Component render)
      }
      return null;
    }

    const body = await res.json().catch(() => null);
    const newAccessToken = body?.token || body?.accessToken;
    if (!newAccessToken) return null;
    const rotatedRefresh = extractRefreshTokenFromResponse(res) || refreshToken;

    try {
      await session.setSessionTokens?.(newAccessToken, rotatedRefresh);
    } catch {
      // Server Component render cannot mutate cookies; token still works for this request.
    }

    return newAccessToken;
  } catch {
    return null;
  }
}

/**
 * @param {string} path Backend path, e.g. "/api/loads"
 * @param {object} [options]
 * @param {string} [options.token] Bearer token
 * @param {RequestInit} [options.init]
 */
export async function apiFetch(
  path,
  {
    token,
    companyId,
    demoMode = false,
    init = {},
    timeoutMs = DEFAULT_TIMEOUT_MS,
    autoRefresh = true,
    returnMeta = false,
  } = {}
) {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (companyId) headers.set("X-Company-Id", companyId);
  if (demoMode) headers.set("X-Demo-Mode", "true");

  const forwardMeta = await getForwardedRequestMeta();
  if (forwardMeta.userAgent && !headers.has("User-Agent")) {
    headers.set("User-Agent", forwardMeta.userAgent);
  }
  if (forwardMeta.clientIp && process.env.BFF_PROXY_SECRET) {
    if (!headers.has("X-Client-IP")) headers.set("X-Client-IP", forwardMeta.clientIp);
    if (!headers.has("X-BFF-Proxy-Secret")) headers.set("X-BFF-Proxy-Secret", process.env.BFF_PROXY_SECRET);
  }

  let response = await fetchWithTimeout(`${API_BASE_URL}${path}`, { ...init, headers }, timeoutMs);

  const isAuthBypassPath =
    path.startsWith("/api/auth/login") ||
    path.startsWith("/api/auth/register") ||
    path.startsWith("/api/auth/refresh") ||
    path.startsWith("/api/auth/mfa/verify");

  if (response.status === 401 && token && autoRefresh && !isAuthBypassPath) {
    const newToken = await attemptSessionRefresh(forwardMeta);
    if (newToken) {
      const retryHeaders = new Headers(headers);
      retryHeaders.set("Authorization", `Bearer ${newToken}`);
      response = await fetchWithTimeout(`${API_BASE_URL}${path}`, { ...init, headers: retryHeaders }, timeoutMs);
    }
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

  if (returnMeta) {
    return {
      data: body,
      refreshToken: extractRefreshTokenFromResponse(response),
    };
  }
  return body;
}
