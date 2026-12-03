import { NextResponse } from "next/server";
import { ApiError, apiFetch } from "@/lib/api";
import { getCarrierContext } from "@/lib/carrier-context.server";
import { validateCSRFToken } from "@/lib/session";

const DEFAULT_ALLOWED_QUERY_PARAMS = new Set([
  "page",
  "limit",
  "sort",
  "order",
  "query",
  "q",
  "search",
  "status",
  "type",
  "category",
  "equipmentType",
  "carrierId",
  "loadId",
  "companyId",
  "customerId",
  "from",
  "to",
  "startDate",
  "endDate",
  "days",
  "windowDays",
  "format",
  "includeArchived",
  "archived",
  "severity",
  "stage",
  "tab",
  "mode",
  "month",
  "year",
]);

export function filterQueryParams(request, allowedParams) {
  const allowSet = allowedParams ? new Set(allowedParams) : DEFAULT_ALLOWED_QUERY_PARAMS;
  const incoming = new URL(request.url).searchParams;
  const filtered = new URLSearchParams();
  for (const [key, value] of incoming.entries()) {
    if (key.includes("$") || key.includes("[") || key.includes("]")) continue;
    if (allowSet.has(key)) {
      filtered.append(key, value);
    }
  }
  return filtered.toString();
}

export async function assertValidCsrf(request) {
  const valid = await validateCSRFToken(request);
  if (!valid) {
    throw new ApiError("Invalid or missing CSRF token. Please refresh and try again.", {
      status: 403,
      code: "CSRF_INVALID",
    });
  }
}

/**
 * Shared helpers for the company-scoped BFF routes.
 *
 * Every tenant route resolves the active company from the server-side session
 * cookie (never from a client-supplied header) and forwards that verified
 * context to the backend. The backend remains the source of truth for
 * membership and role checks; these helpers only guarantee that the browser
 * cannot widen its own scope.
 */

export function ensureCompanyMatch(context, companyId) {
  if (!companyId || String(context.companyId) !== String(companyId)) {
    throw new ApiError("Active company context does not match the requested company.", {
      status: 403,
      code: "COMPANY_CONTEXT_MISMATCH",
    });
  }
}

export async function requireToken() {
  const { getSessionToken } = await import("@/lib/session");
  const token = await getSessionToken();
  if (!token) {
    throw new ApiError("Sign in required.", { status: 401, code: "AUTH_REQUIRED" });
  }
  return token;
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new ApiError("Invalid request body.", { status: 400, code: "INVALID_BODY" });
  }
}

export function errorResponse(error, fallback) {
  // `apiFetch` throws `ApiError` for every non-2xx backend response, so the
  // normal path preserves the upstream status. Errors that carry a numeric
  // status but are not `ApiError` (for example an abort or a wrapped error)
  // are also honoured: a client error must never be reported as a server error.
  const status = error instanceof ApiError ? error.status : Number(error && error.status);
  if (Number.isInteger(status) && status >= 400 && status <= 599) {
    const isFriendlyGatewayError =
      error?.code === "BACKEND_TIMEOUT" || error?.code === "BACKEND_UNREACHABLE";
    const message = status >= 500 && !isFriendlyGatewayError ? fallback : error.message;
    if (status >= 500) {
      console.error(fallback, error);
    }
    return NextResponse.json(
      { success: false, error: message, code: error.code },
      { status }
    );
  }
  console.error(fallback, error);
  return NextResponse.json({ success: false, error: fallback }, { status: 500 });
}

/**
 * Builds GET/POST handlers for a company-scoped collection route.
 */
export function collectionHandlers({ resource, createStatus = 201, allowedParams } = {}) {
  return {
    async GET(request) {
      try {
        const context = await getCarrierContext();
        const query = filterQueryParams(request, allowedParams);
        const suffix = query ? `?${query}` : "";
        return NextResponse.json(await apiFetch(`/api/${resource}${suffix}`, context));
      } catch (error) {
        return errorResponse(error, `Could not load ${resource}.`);
      }
    },
    async POST(request) {
      try {
        await assertValidCsrf(request);
        const context = await getCarrierContext();
        const body = await readJson(request);
        const result = await apiFetch(`/api/${resource}`, {
          ...context,
          init: { method: "POST", body: JSON.stringify(body) },
        });
        return NextResponse.json(result, { status: createStatus });
      } catch (error) {
        return errorResponse(error, `Could not create ${resource}.`);
      }
    },
  };
}

export function actionHandler({ buildPath, method = "POST", status = 200, requireBody = false, fallback = "Action failed.", allowedParams }) {
  return async function handleAction(request, routeContext) {
    try {
      if (method !== "GET" && method !== "HEAD") {
        await assertValidCsrf(request);
      }
      const context = await getCarrierContext();
      const params = routeContext?.params ? await routeContext.params : {};
      const query = filterQueryParams(request, allowedParams);
      const basePath = typeof buildPath === "function" ? buildPath(params, context) : buildPath;
      const targetPath = query ? `${basePath}?${query}` : basePath;

      let rawBody;
      if (method !== "GET" && method !== "DELETE") {
        const text = await request.text();
        if (text) {
          try {
            JSON.parse(text);
            rawBody = text;
          } catch {
            throw new ApiError("Invalid request body.", { status: 400, code: "INVALID_BODY" });
          }
        } else if (requireBody) {
          throw new ApiError("Request body is required.", { status: 400, code: "MISSING_BODY" });
        } else {
          rawBody = "{}";
        }
      }

      const headers = {};
      const idempotencyKey = request.headers.get("x-idempotency-key");
      if (idempotencyKey) headers["X-Idempotency-Key"] = idempotencyKey;

      const result = await apiFetch(targetPath, {
        ...context,
        init: {
          method,
          headers,
          ...(rawBody !== undefined ? { body: rawBody } : {}),
        },
      });
      return NextResponse.json(result, { status });
    } catch (error) {
      return errorResponse(error, fallback);
    }
  };
}

/**
 * Builds GET/PATCH/DELETE handlers for a single-resource route.
 */
export function itemHandlers({ resource, idParam = "id", deleteEnabled = true, allowedParams }) {
  const build = async (request, params, init, fallback) => {
    const context = await getCarrierContext();
    const { [idParam]: id } = await params;
    const query = filterQueryParams(request, allowedParams);
    const suffix = query ? `?${query}` : "";
    const result = await apiFetch(`/api/${resource}/${encodeURIComponent(id)}${suffix}`, {
      ...context,
      ...(init ? { init } : {}),
    });
    if (!result) return fallback;
    return result;
  };

  return {
    async GET(request, { params }) {
      try {
        return NextResponse.json(await build(request, params, null, null));
      } catch (error) {
        return errorResponse(error, "Could not load record.");
      }
    },
    async PATCH(request, { params }) {
      try {
        await assertValidCsrf(request);
        const body = await readJson(request);
        return NextResponse.json(
          await build(request, params, { method: "PATCH", body: JSON.stringify(body) }, null)
        );
      } catch (error) {
        return errorResponse(error, "Could not update record.");
      }
    },
    ...(deleteEnabled
      ? {
          async DELETE(request, { params }) {
            try {
              await assertValidCsrf(request);
              return NextResponse.json(
                await build(request, params, { method: "DELETE" }, null)
              );
            } catch (error) {
              return errorResponse(error, "Could not delete record.");
            }
          },
        }
      : {}),
  };
}