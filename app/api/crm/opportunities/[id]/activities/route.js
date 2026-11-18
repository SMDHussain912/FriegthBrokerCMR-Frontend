import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";
import { errorResponse, readJson } from "@/lib/tenant-bff";
import { getCarrierContext } from "@/lib/carrier-context.server";

export async function POST(request, { params }) {
  try {
    const context = await getCarrierContext();
    const { id } = await params;
    const body = await readJson(request);
    const result = await apiFetch(`/api/crm/opportunities/${encodeURIComponent(id)}/activities`, {
      ...context,
      init: { method: "POST", body: JSON.stringify(body) },
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return errorResponse(error, "Could not record activity.");
  }
}
