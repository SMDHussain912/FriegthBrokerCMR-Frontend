/**
 * BFF route: refresh access token using the httpOnly refresh cookie.
 */

import { NextResponse } from "next/server";
import { apiFetch, ApiError } from "@/lib/api";
import { clearSessionToken, getRefreshToken, setSessionTokens, validateCSRFToken } from "@/lib/session";

export async function POST(request) {
  const csrfValid = await validateCSRFToken(request);
  if (!csrfValid) {
    return NextResponse.json(
      { success: false, error: "Invalid request. Please refresh and try again.", code: "CSRF_INVALID" },
      { status: 403 }
    );
  }

  const refreshToken = await getRefreshToken();
  if (!refreshToken) {
    await clearSessionToken();
    return NextResponse.json(
      { success: false, error: "Your session has expired. Please sign in again.", code: "REFRESH_TOKEN_REQUIRED" },
      { status: 401 }
    );
  }

  try {
    const { data: result, refreshToken: rotatedRefresh } = await apiFetch("/api/auth/refresh", {
      returnMeta: true,
      autoRefresh: false,
      init: {
        method: "POST",
        body: JSON.stringify({ refreshToken }),
      },
    });

    const newAccessToken = result?.token || result?.accessToken;
    if (!newAccessToken) {
      await clearSessionToken();
      return NextResponse.json(
        { success: false, error: "Session refresh failed.", code: "REFRESH_FAILED" },
        { status: 401 }
      );
    }

    await setSessionTokens(newAccessToken, rotatedRefresh || refreshToken);
    return NextResponse.json({
      success: true,
      user: result.user,
    });
  } catch (error) {
    await clearSessionToken();
    if (error instanceof ApiError) {
      return NextResponse.json(
        {
          success: false,
          error: error.status >= 500 ? "Unable to refresh session." : error.message,
          code: error.code || "SESSION_EXPIRED",
        },
        { status: error.status >= 500 ? error.status : 401 }
      );
    }
    return NextResponse.json(
      { success: false, error: "Unable to refresh session.", code: "SESSION_EXPIRED" },
      { status: 401 }
    );
  }
}
