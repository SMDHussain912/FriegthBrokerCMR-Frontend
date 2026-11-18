import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";
import { errorResponse, readJson } from "@/lib/tenant-bff";
import { getCarrierContext } from "@/lib/carrier-context.server";

export async function GET(request, { params }) {
  try {
    const context = await getCarrierContext();
    const { loadId } = await params;
    const result = await apiFetch(`/api/tms/loads/${encodeURIComponent(loadId)}/financials`, context);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error, "Could not load financials.");
  }
}

export async function PUT(request, { params }) {
  try {
    const context = await getCarrierContext();
    const { loadId } = await params;
    const body = await readJson(request);
    const result = await apiFetch(`/api/tms/loads/${encodeURIComponent(loadId)}/financials`, {
      ...context,
      init: { method: "PUT", body: JSON.stringify(body) },
    });
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error, "Could not update financials.");
  }
}
