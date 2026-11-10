import { forwardCarrierRequest } from "@/lib/carrier-bff";
import { NextResponse } from "next/server";

export async function GET(_request, { params }) {
  const { id } = await params;
  return forwardCarrierRequest(`/api/carriers/${encodeURIComponent(id)}`);
}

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

  const { id } = await params;
  return forwardCarrierRequest(`/api/carriers/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}
