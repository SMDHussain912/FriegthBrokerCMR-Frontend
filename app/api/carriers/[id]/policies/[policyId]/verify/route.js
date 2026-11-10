import { NextResponse } from "next/server";
import { forwardCarrierRequest } from "@/lib/carrier-bff";

export async function PATCH(request, { params }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid request body.", code: "INVALID_BODY" },
      { status: 400 }
    );
  }

  const { id, policyId } = await params;
  return forwardCarrierRequest(
    `/api/carriers/${encodeURIComponent(id)}/policies/${encodeURIComponent(policyId)}/verify`,
    { method: "PATCH", body: JSON.stringify(body) }
  );
}