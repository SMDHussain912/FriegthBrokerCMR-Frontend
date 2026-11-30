import { NextResponse } from "next/server";
import { apiFetch, ApiError } from "@/lib/api";
import { validateCSRFToken } from "@/lib/session";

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
    return NextResponse.json(
      { success: false, error: "Invalid request body." },
      { status: 400 }
    );
  }

  const token = typeof body?.token === "string" ? body.token.trim() : "";
  const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";

  if (!token || !newPassword) {
    return NextResponse.json(
      { success: false, error: "Reset token and new password are required." },
      { status: 400 }
    );
  }

  const passwordErrors = [];
  if (newPassword.length < 12) passwordErrors.push("at least 12 characters");
  if (!/[A-Z]/.test(newPassword)) passwordErrors.push("one uppercase letter");
  if (!/[a-z]/.test(newPassword)) passwordErrors.push("one lowercase letter");
  if (!/[0-9]/.test(newPassword)) passwordErrors.push("one number");
  if (!/[^A-Za-z0-9]/.test(newPassword)) passwordErrors.push("one special character");

  if (passwordErrors.length > 0) {
    return NextResponse.json(
      {
        success: false,
        error: `Password must contain: ${passwordErrors.join(", ")}.`,
        code: "WEAK_PASSWORD",
      },
      { status: 400 }
    );
  }

  try {
    const result = await apiFetch("/api/auth/password/reset/confirm", {
      init: {
        method: "POST",
        body: JSON.stringify({ token, newPassword }),
      },
    });
    return NextResponse.json({
      success: true,
      message: result?.message || "Password reset successfully. You can now sign in.",
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, error: error.message || "Invalid or expired reset token.", code: error.code },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { success: false, error: "Unable to reset password right now." },
      { status: 500 }
    );
  }
}
