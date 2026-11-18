import { NextResponse } from "next/server";
import { ApiError, apiFetch } from "@/lib/api";
import { getSessionToken } from "@/lib/session";
import { getCarrierContext } from "@/lib/carrier-context.server";

function ensureMatch(context, companyId) {
  if (!context.companyId || String(context.companyId) !== String(companyId)) {
    throw new ApiError("Active company context does not match requested company.", { status: 403, code: "COMPANY_CONTEXT_MISMATCH" });
  }
}

export async function GET(_request, { params }) {
  const { companyId } = await params;
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ success: false, error: "Sign in required.", code: "AUTH_REQUIRED" }, { status: 401 });
  }
  try {
    const result = await apiFetch(`/api/companies/${encodeURIComponent(companyId)}`, { token });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ success: false, error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json({ success: false, error: "Could not load company." }, { status: 500 });
  }
}

export async function PATCH(request, { params }) {
  const { companyId } = await params;
  let body;
  try { body = await request.json(); } catch {
    return NextResponse.json({ success: false, error: "Invalid request body.", code: "INVALID_BODY" }, { status: 400 });
  }
  try {
    const context = await getCarrierContext();
    ensureMatch(context, companyId);
    const result = await apiFetch(`/api/companies/${encodeURIComponent(companyId)}`, {
      ...context,
      init: { method: "PATCH", body: JSON.stringify(body) },
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ success: false, error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json({ success: false, error: "Could not update company." }, { status: 500 });
  }
}
