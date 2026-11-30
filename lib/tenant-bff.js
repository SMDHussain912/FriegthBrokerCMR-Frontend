import { NextResponse } from "next/server";
import { ApiError, apiFetch } from "@/lib/api";
import { getCarrierContext } from "@/lib/carrier-context.server";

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
    return NextResponse.json(
      { success: false, error: error.message, code: error.code },
      { status }
    );
  }
  console.error(fallback, error);
  return NextResponse.json({ success: false, error: fallback }, { status: 500 });
}

/**
 * Builds GET/POST handlers for a company-scoped collection route.
 */
export function collectionHandlers({ resource, createStatus = 201 }) {
  return {
    async GET(request) {
      try {
        const context = await getCarrierContext();
        const query = new URL(request.url).searchParams.toString();
        const suffix = query ? `?${query}` : "";
        return NextResponse.json(await apiFetch(`/api/${resource}${suffix}`, context));
      } catch (error) {
        return errorResponse(error, `Could not load ${resource}.`);
      }
    },
    async POST(request) {
      try {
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

export function actionHandler({ buildPath, method = "POST", status = 200, requireBody = false, fallback = "Action failed." }) {
  return async function handleAction(request, routeContext) {
    try {
      const context = await getCarrierContext();
      const params = routeContext?.params ? await routeContext.params : {};
      const query = new URL(request.url).searchParams.toString();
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
export function itemHandlers({ resource, idParam = "id", deleteEnabled = true }) {
  const build = async (request, params, init, fallback) => {
    const context = await getCarrierContext();
    const { [idParam]: id } = await params;
    const query = new URL(request.url).searchParams.toString();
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