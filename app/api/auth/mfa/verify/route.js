/**
 * BFF route: verify MFA code and complete sign-in.
 */

import { NextResponse } from "next/server";
import { apiFetch, ApiError } from "@/lib/api";
import { clearCompanyContext, setActiveCompanyId, setSessionTokens, validateCSRFToken } from "@/lib/session";

export async function POST(request) {
  const csrfValid = await validateCSRFToken(request);
  if (!csrfValid) {
    return NextResponse.json(
      { success: false, error: "Invalid request. Please refresh and try again.", code: "CSRF_INVALID" },
      { status: 403 }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request body." }, { status: 400 });
  }

  const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim() : "";
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  const method = body?.method === "backup_code" ? "backup_code" : "totp";

  if (!sessionId || !code) {
    return NextResponse.json(
      { success: false, error: "Session ID and verification code are required.", code: "MFA_REQUIRED" },
      { status: 400 }
    );
  }

  try {
    const { data: result, refreshToken } = await apiFetch("/api/auth/mfa/verify", {
      returnMeta: true,
      init: {
        method: "POST",
        body: JSON.stringify({ sessionId, code, method }),
      },
    });

    const token = result?.token || result?.accessToken;
    if (!token) {
      return NextResponse.json(
        { success: false, error: "Authentication service did not return a session token." },
        { status: 502 }
      );
    }

    await clearCompanyContext();
    await setSessionTokens(token, refreshToken);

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
      // Non-fatal: user can pick a company from /dashboard/companies
    }

    return NextResponse.json({
      success: true,
      user: result.user,
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, error: error.status >= 500 ? "Unexpected error while verifying MFA." : error.message, code: error.code },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { success: false, error: "Unexpected error while verifying MFA." },
      { status: 500 }
    );
  }
}
