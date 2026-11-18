import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";
import { errorResponse, readJson } from "@/lib/tenant-bff";
import { getCarrierContext } from "@/lib/carrier-context.server";

export async function POST(request, { params }) {
  try {
    const context = await getCarrierContext();
    const { stopId } = await params;
    const body = await readJson(request);
    const result = await apiFetch(`/api/tms/stops/${encodeURIComponent(stopId)}/status`, {
      ...context,
      init: { method: "POST", body: JSON.stringify(body) },
    });
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error, "Could not update stop status.");
  }
}
