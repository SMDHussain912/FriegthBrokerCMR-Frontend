import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";
import { errorResponse, readJson } from "@/lib/tenant-bff";
import { getCarrierContext } from "@/lib/carrier-context.server";

function querySuffix(request) {
  const query = new URL(request.url).searchParams.toString();
  return query ? `?${query}` : "";
}

export async function GET(request, { params }) {
  try {
    const context = await getCarrierContext();
    const { loadId } = await params;
    const result = await apiFetch(
      `/api/tms/loads/${encodeURIComponent(loadId)}/tenders${querySuffix(request)}`,
      context
    );
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error, "Could not load records.");
  }
}

export async function POST(request, { params }) {
  try {
    const context = await getCarrierContext();
    const { loadId } = await params;
    const body = await readJson(request);
    const result = await apiFetch(`/api/tms/loads/${encodeURIComponent(loadId)}/tenders`, {
      ...context,
      init: { method: "POST", body: JSON.stringify(body) },
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return errorResponse(error, "Could not create record.");
  }
}
