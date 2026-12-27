import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const cookieStore = new Map();
const mockCookies = {
  get: (name) => (cookieStore.has(name) ? { value: cookieStore.get(name) } : undefined),
  set: (name, value) => cookieStore.set(name, value),
  delete: (name) => cookieStore.delete(name),
};

vi.mock("next/headers", () => ({
  cookies: async () => mockCookies,
  headers: async () => new Headers({ "user-agent": "Vitest/1.0", "x-forwarded-for": "203.0.113.5" }),
}));

const { apiFetch } = await import("@/lib/api");
const { filterQueryParams, errorResponse } = await import("@/lib/tenant-bff");
const { securityHeaders } = await import("@/lib/security-headers");
const { proxy } = await import("@/proxy");
const { POST: mfaVerify } = await import("@/app/api/auth/mfa/verify/route");
const { POST: refreshRoute } = await import("@/app/api/auth/refresh/route");
const { REFRESH_COOKIE, SESSION_COOKIE } = await import("@/lib/constants");

describe("Stage 2 Frontend BFF & Proxy Hardening", () => {
  beforeEach(() => {
    cookieStore.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("apiFetch refreshes once on 401 when refresh cookie exists and retries with new token", async () => {
    cookieStore.set(SESSION_COOKIE, "expired-jwt");
    cookieStore.set(REFRESH_COOKIE, "valid-refresh-1");

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Token expired" }), { status: 401 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, accessToken: "fresh-jwt" }), {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "Set-Cookie": "refreshToken=rotated-refresh-2; HttpOnly; Path=/",
          },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, loads: [] }), { status: 200 })
      );

    vi.stubGlobal("fetch", fetchMock);

    const data = await apiFetch("/api/loads", { token: "expired-jwt" });
    expect(data).toEqual({ success: true, loads: [] });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1][0]).toContain("/api/auth/refresh");
    expect(fetchMock.mock.calls[2][1].headers.get("Authorization")).toBe("Bearer fresh-jwt");
    expect(cookieStore.get(SESSION_COOKIE)).toBe("fresh-jwt");
    expect(cookieStore.get(REFRESH_COOKIE)).toBe("rotated-refresh-2");
  });

  it("apiFetch throws friendly 503 BACKEND_TIMEOUT on AbortError", async () => {
    const abortErr = new Error("Aborted");
    abortErr.name = "AbortError";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(abortErr));

    await expect(apiFetch("/api/health")).rejects.toMatchObject({
      status: 503,
      code: "BACKEND_TIMEOUT",
    });
  });

  it("POST /api/auth/mfa/verify exchanges MFA code for session and refresh cookies", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ success: true, token: "mfa-jwt", user: { email: "a@b.com" } }),
            {
              status: 200,
              headers: {
                "Content-Type": "application/json",
                "Set-Cookie": "refreshToken=mfa-refresh; HttpOnly; Path=/",
              },
            }
          )
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ success: true, companies: [] }), { status: 200 })
        )
    );

    const req = new Request("http://localhost:3000/api/auth/mfa/verify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        cookie: "fbc_csrf=csrf123",
        "x-csrf-token": "csrf123",
      },
      body: JSON.stringify({ sessionId: "sess-1", code: "123456", method: "totp" }),
    });

    const res = await mfaVerify(req);
    expect(res.status).toBe(200);
    expect(cookieStore.get(SESSION_COOKIE)).toBe("mfa-jwt");
    expect(cookieStore.get(REFRESH_COOKIE)).toBe("mfa-refresh");
  });

  it("POST /api/auth/refresh returns 401 when refresh cookie is absent", async () => {
    const req = new Request("http://localhost:3000/api/auth/refresh", {
      method: "POST",
      headers: {
        cookie: "fbc_csrf=csrf123",
        "x-csrf-token": "csrf123",
      },
    });
    const res = await refreshRoute(req);
    expect(res.status).toBe(401);
  });

  it("filterQueryParams allow-lists query params and strips operator injection", () => {
    const req = new Request(
      "http://localhost:3000/api/loads?status=POSTED&limit=25&evilParam=1&status[$ne]=PAID"
    );
    const qs = filterQueryParams(req);
    expect(qs).toBe("status=POSTED&limit=25");
  });

  it("errorResponse masks upstream 5xx error messages", async () => {
    const { ApiError } = await import("@/lib/api");
    const res = errorResponse(
      new ApiError("MongoNetworkError: internal host 10.0.0.5", { status: 500, code: "DB_ERR" }),
      "Could not load records."
    );
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe("Could not load records.");
  });

  it("proxy allows ?month= and ?contact= queries without false-positive blocking", async () => {
    const { NextRequest } = await import("next/server");
    const req = new NextRequest("http://localhost:3000/dashboard/reports?month=2026-12&contact=alice", {
      headers: { cookie: `${SESSION_COOKIE}=valid` },
    });
    const res = await proxy(req);
    expect(res.status).toBe(200);
  });

  it("securityHeaders sets x-nonce on request headers and tightens connect-src", () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const req = new Request("https://app.example.com/dashboard");
      const res = securityHeaders(req);
      const csp = res.headers.get("Content-Security-Policy");
      expect(res.headers.get("x-middleware-request-content-security-policy")).toBe(csp);
      expect(csp).toContain("connect-src 'self'");
      expect(csp).not.toContain("*.vercel.app");
      expect(res.headers.get("Cross-Origin-Embedder-Policy")).toBe("credentialless");
      expect(res.headers.get("x-middleware-request-x-nonce")).toBeTruthy();
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});
