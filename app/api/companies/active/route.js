import { NextResponse } from "next/server";
import { ApiError, apiFetch } from "@/lib/api";
import {
  clearCompanyContext,
  getActiveCompanyId,
  getSessionToken,
  isDemoModeEnabled,
  setActiveCompanyId,
  setDemoModeEnabled,
} from "@/lib/session";

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

export async function GET() {
  return NextResponse.json({
    success: true,
    companyId: await getActiveCompanyId(),
    demoMode: await isDemoModeEnabled(),
  });
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid request body.", code: "INVALID_BODY" },
      { status: 400 }
    );
  }

  if (body?.demoMode === true) {
    await setDemoModeEnabled();
    return NextResponse.json({ success: true, companyId: null, demoMode: true });
  }

  const companyId = typeof body?.companyId === "string" ? body.companyId.trim() : "";
  if (!OBJECT_ID_PATTERN.test(companyId)) {
    return NextResponse.json(
      { success: false, error: "Enter a valid 24-character company ID.", code: "INVALID_COMPANY_CONTEXT" },
      { status: 400 }
    );
  }

  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json(
      { success: false, error: "Sign in before selecting a company.", code: "AUTH_REQUIRED" },
      { status: 401 }
    );
  }

  try {
    // The impossible status value returns no carrier rows while the backend
    // verifies active membership for this exact company ID.
    await apiFetch("/api/carriers?status=__ACTIVE_COMPANY_MEMBERSHIP_CHECK__", {
      token,
      companyId,
    });
    await setActiveCompanyId(companyId);
    return NextResponse.json({ success: true, companyId, demoMode: false });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, error: error.message, code: error.code },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { success: false, error: "Could not validate company membership.", code: "COMPANY_VALIDATION_FAILED" },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  await clearCompanyContext();
  return NextResponse.json({ success: true, companyId: null, demoMode: false });
}