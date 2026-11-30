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

  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || !emailRegex.test(email)) {
    return NextResponse.json(
      { success: false, error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  try {
    await apiFetch("/api/auth/password/reset/request", {
      init: {
        method: "POST",
        body: JSON.stringify({ email }),
      },
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) {
      return NextResponse.json(
        { success: false, error: "Too many reset requests. Please try again later.", code: "RATE_LIMITED" },
        { status: 429 }
      );
    }
    // Intentionally do not leak account existence or internal errors
  }

  return NextResponse.json({
    success: true,
    message: "If an account exists for that email, password reset instructions have been sent.",
  });
}
