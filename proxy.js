/**
 * Next.js 16 Proxy (formerly Middleware)
 *
 * - Authentication gate for protected routes
 * - Comprehensive security headers (CSP with request nonce, HSTS, etc.)
 * - Request header sanitization logging
 *
 * Note: CSRF is enforced via double-submit token validation in BFF route handlers,
 * and rate limiting is enforced by the backend (express-rate-limit + Redis).
 */

import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/constants";
import { securityHeadersMiddleware } from "@/lib/security-headers";

const PROTECTED_PREFIXES = ["/dashboard", "/loads", "/carriers"];

function sanitizeRequest(request, ip = "unknown") {
  const overrideHeaders = ["x-original-url", "x-rewrite-url"];
  overrideHeaders.forEach((h) => {
    if (request.headers.has(h)) {
      console.warn(`[Security] Suspicious header detected: ${h} from ${ip}`);
    }
  });

  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = request.headers.get("host");
  if (forwardedHost && host && forwardedHost !== host) {
    console.warn(`[Security] Mismatched x-forwarded-host (${forwardedHost} vs ${host}) from ${ip}`);
  }
}

export async function proxy(request) {
  const { pathname } = request.nextUrl;
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";

  const response = await securityHeadersMiddleware(request);
  sanitizeRequest(request, ip);

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const hasCookie = Boolean(request.cookies.get(SESSION_COOKIE)?.value);

  if (isProtected && !hasCookie) {
    const loginUrl = new URL("/", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const internalRoutes = ["/api/auth/me"];
  if (internalRoutes.some((r) => pathname.startsWith(r)) && request.method !== "GET") {
    return NextResponse.json(
      { success: false, error: "Method not allowed", code: "METHOD_NOT_ALLOWED" },
      { status: 405 }
    );
  }

  return response;
}

export { proxy as middleware };
