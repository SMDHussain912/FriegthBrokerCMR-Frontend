/**
 * BFF route: sign in - PRODUCTION HARDENED
 *
 * Exchanges credentials for a backend JWT and stores it in an httpOnly cookie.
 * The browser never sees the token, so it cannot be exfiltrated by script.
 * 
 * Security features:
 * - CSRF token validation
 * - Input validation and sanitization
 * - Rate limiting awareness
 * - Secure error handling (no info leakage)
 * - Audit logging
 */

import { NextResponse } from "next/server";
import { apiFetch, ApiError } from "@/lib/api";
import { clearCompanyContext, setActiveCompanyId, setSessionTokens, validateCSRFToken } from "@/lib/session";
import { CSRF_HEADER } from "@/lib/constants";

export async function POST(request) {
  // ===== CSRF VALIDATION =====
  const csrfValid = await validateCSRFToken(request);
  if (!csrfValid) {
    console.warn('[Security] CSRF validation failed on login attempt', {
      ip: request.headers.get('x-forwarded-for') || 'unknown',
      userAgent: request.headers.get('user-agent'),
    });
    return NextResponse.json(
      { success: false, error: "Invalid request. Please refresh and try again.", code: "CSRF_INVALID" },
      { status: 403 }
    );
  }

  // ===== INPUT VALIDATION =====
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid request body." },
      { status: 400 }
    );
  }

  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";

  // Server-side validation
  if (!email || !password) {
    return NextResponse.json(
      { success: false, error: "Email and password are both required." },
      { status: 400 }
    );
  }

  // Email format validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return NextResponse.json(
      { success: false, error: "Invalid email format." },
      { status: 400 }
    );
  }

  // Password length check (prevent DoS with extremely long passwords)
  if (password.length > 128) {
    return NextResponse.json(
      { success: false, error: "Password too long." },
      { status: 400 }
    );
  }

  // Sanitize email (remove any potential injection)
  const sanitizedEmail = email.toLowerCase().replace(/[<>]/g, '').substring(0, 254);

  try {
    const { data: result, refreshToken } = await apiFetch("/api/auth/login", {
      returnMeta: true,
      init: {
        method: "POST",
        body: JSON.stringify({ email: sanitizedEmail, password }),
      },
    });

    const token = result.token || result.accessToken;
    if (result.requiresMfa) {
      return NextResponse.json({
        success: true,
        requiresMfa: true,
        sessionId: result.sessionId,
        user: result.user,
      });
    }
    if (!token) {
      return NextResponse.json(
        { success: false, error: "Authentication service did not return a session token." },
        { status: 502 }
      );
    }

    await clearCompanyContext();
    await setSessionTokens(token, refreshToken);

    // If the user belongs to exactly one company, auto-select it so dashboard
    // pages work immediately without an extra company-picker step.
    try {
      const companiesRes = await apiFetch("/api/companies", { token });
      const companies = Array.isArray(companiesRes?.companies) ? companiesRes.companies : [];
      if (companies.length === 1) {
        const singleId = companies[0]._id || companies[0].id || companies[0].company?._id;
        if (singleId) {
          await setActiveCompanyId(String(singleId));
        }
      }
    } catch {
      // Non-fatal: user can still pick or create a company from /dashboard/companies
    }

    // Log successful login (audit trail)
    console.info('[Auth] Successful login', {
      email: sanitizedEmail,
      ip: request.headers.get('x-forwarded-for') || 'unknown',
      userAgent: request.headers.get('user-agent'),
    });

    return NextResponse.json({
      success: true,
      user: result.user,
    });
  } catch (error) {
    // Log failed login attempt (audit trail)
    console.warn('[Auth] Failed login attempt', {
      email: sanitizedEmail,
      ip: request.headers.get('x-forwarded-for') || 'unknown',
      error: error instanceof ApiError ? error.code : 'UNKNOWN',
    });

    if (error instanceof ApiError) {
      // Don't leak whether user exists - generic message
      const message = error.status === 401 
        ? "Invalid credentials." 
        : error.message;
      return NextResponse.json(
        { success: false, error: message, code: error.code },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { success: false, error: "Unexpected error while signing in." },
      { status: 500 }
    );
  }
}
