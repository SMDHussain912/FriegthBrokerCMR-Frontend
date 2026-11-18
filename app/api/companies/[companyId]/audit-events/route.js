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
    const result = await apiFetch(`/api/companies/${encodeURIComponent(companyId)}/audit-events${suffix}`, context);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ success: false, error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json({ success: false, error: "Could not load audit events." }, { status: 500 });
  }
}
