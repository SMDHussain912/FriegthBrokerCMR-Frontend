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
  if (!token) return NextResponse.json({error:"Enter the verification token."},{status:400});

  try {
    const result = await apiFetch("/api/auth/email/verify/confirm", {
      init: {method:"POST", body:JSON.stringify({token})},
    });
    return NextResponse.json({success:result.success});
  } catch (error) {
    return NextResponse.json({error:error instanceof ApiError ? error.message : "Verification is unavailable."},
      {status:error instanceof ApiError ? error.status : 500});
  }
}
