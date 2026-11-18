import { NextResponse } from "next/server";
import { ApiError, apiFetch } from "@/lib/api";
import { getCarrierContext } from "@/lib/carrier-context.server";

function ensureMatch(context, companyId) {
  if (!context.companyId || String(context.companyId) !== String(companyId)) {
    throw new ApiError("Active company context does not match requested company.", { status: 403, code: "COMPANY_CONTEXT_MISMATCH" });
  }
}

export async function PATCH(request, { params }) {
  const { companyId, membershipId } = await params;
  let body;
  try { body = await request.json(); } catch {
    return NextResponse.json({ success: false, error: "Invalid request body.", code: "INVALID_BODY" }, { status: 400 });
  }
  try {
    const context = await getCarrierContext();
    ensureMatch(context, companyId);
    const result = await apiFetch(`/api/companies/${encodeURIComponent(companyId)}/members/${encodeURIComponent(membershipId)}`, {
      ...context,
      init: { method: "PATCH", body: JSON.stringify(body) },
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ success: false, error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json({ success: false, error: "Could not update member." }, { status: 500 });
  }
}

export async function DELETE(_request, { params }) {
  const { companyId, membershipId } = await params;
  try {
    const context = await getCarrierContext();
    ensureMatch(context, companyId);
    const result = await apiFetch(`/api/companies/${encodeURIComponent(companyId)}/members/${encodeURIComponent(membershipId)}`, {
      ...context,
      init: { method: "DELETE" },
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ success: false, error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json({ success: false, error: "Could not remove member." }, { status: 500 });
  }
}
