/**
 * BFF route: register a new account - PRODUCTION HARDENED
 *
 * Forwards name, email, password and role to the backend, then stores the
 * returned JWT in an httpOnly session cookie so the browser never sees it.
 * 
 * Security features:
 * - CSRF token validation
 * - Strong password requirements
 * - Input validation and sanitization
 * - Rate limiting awareness
 * - Secure error handling (no info leakage)
 * - Audit logging
 */

import { NextResponse } from "next/server";
import { apiFetch, ApiError } from "@/lib/api";
import { setSessionToken, validateCSRFToken } from "@/lib/session";

export async function POST(request) {
  // ===== CSRF VALIDATION =====
  const csrfValid = await validateCSRFToken(request);
  if (!csrfValid) {
    console.warn('[Security] CSRF validation failed on registration attempt', {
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

  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";

  // Server-side validation
  if (!name || !email || !password) {
    return NextResponse.json(
      { success: false, error: "Name, email, and password are all required." },
      { status: 400 }
    );
  }

  // Name validation
  if (name.length < 2 || name.length > 100) {
    return NextResponse.json(
      { success: false, error: "Name must be between 2 and 100 characters." },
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

  // Strong password requirements
  const passwordErrors = [];
  if (password.length < 12) passwordErrors.push("at least 12 characters");
  if (!/[A-Z]/.test(password)) passwordErrors.push("one uppercase letter");
  if (!/[a-z]/.test(password)) passwordErrors.push("one lowercase letter");
  if (!/[0-9]/.test(password)) passwordErrors.push("one number");
  if (!/[^A-Za-z0-9]/.test(password)) passwordErrors.push("one special character");
  
  if (passwordErrors.length > 0) {
    return NextResponse.json(
      { 
        success: false, 
        error: `Password must contain: ${passwordErrors.join(", ")}.`,
        code: "WEAK_PASSWORD"
      },
      { status: 400 }
    );
  }

  // Prevent DoS with extremely long passwords
  if (password.length > 128) {
    return NextResponse.json(
      { success: false, error: "Password too long." },
      { status: 400 }
    );
  }

  // Sanitize inputs
  const sanitizedName = name.replace(/[<>]/g, '').substring(0, 100);
  const sanitizedEmail = email.replace(/[<>]/g, '').substring(0, 254);

  try {
    const result = await apiFetch("/api/auth/register", {
      init: {
        method: "POST",
        body: JSON.stringify({ 
          name: sanitizedName, 
          email: sanitizedEmail, 
          password 
        }),
      },
    });

    if (result.token) {
      await setSessionToken(result.token);
    }

    // Log successful registration (audit trail)
    console.info('[Auth] Successful registration', {
      email: sanitizedEmail,
      ip: request.headers.get('x-forwarded-for') || 'unknown',
      userAgent: request.headers.get('user-agent'),
    });

    return NextResponse.json(result);
  } catch (error) {
    // Log failed registration attempt (audit trail)
    console.warn('[Auth] Failed registration attempt', {
      email: sanitizedEmail,
      ip: request.headers.get('x-forwarded-for') || 'unknown',
      error: error instanceof ApiError ? error.code : 'UNKNOWN',
    });

    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, error: error.message, code: error.code },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { success: false, error: "Unexpected error while creating account." },
      { status: 500 }
    );
  }
}
