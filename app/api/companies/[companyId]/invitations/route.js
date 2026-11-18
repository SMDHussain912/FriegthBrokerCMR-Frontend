import { NextResponse } from "next/server";
import { ApiError, apiFetch } from "@/lib/api";
import { getCarrierContext } from "@/lib/carrier-context.server";

function ensureMatch(context, companyId) {
  if (!context.companyId || String(context.companyId) !== String(companyId)) {
    throw new ApiError("Active company context does not match requested company.", { status: 403, code: "COMPANY_CONTEXT_MISMATCH" });
  }
}

export async function GET(request, { params }) {
  const { companyId } = await params;
  const url = new URL(request.url);
  const qs = url.searchParams.toString();
  const suffix = qs ? `?${qs}` : '';
  try {
    const context = await getCarrierContext();
    ensureMatch(context, companyId);
    const result = await apiFetch(`/api/companies/${encodeURIComponent(companyId)}/invitations${suffix}`, context);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ success: false, error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json({ success: false, error: "Could not load invitations." }, { status: 500 });
  }
}

export async function POST(request, { params }) {
  const { companyId } = await params;
  let body;
  try { body = await request.json(); } catch {
    return NextResponse.json({ success: false, error: "Invalid request body.", code: "INVALID_BODY" }, { status: 400 });
  }
  try {
    const context = await getCarrierContext();
    ensureMatch(context, companyId);
    const result = await apiFetch(`/api/companies/${encodeURIComponent(companyId)}/invitations`, {
      ...context,
      init: { method: "POST", body: JSON.stringify(body) },
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ success: false, error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json({ success: false, error: "Could not create invitation." }, { status: 500 });
  }
}
