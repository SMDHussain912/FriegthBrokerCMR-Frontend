import { NextResponse } from "next/server";
import { forwardCarrierRequest } from "@/lib/carrier-bff";

export async function GET(_request, { params }) {
  const { id } = await params;
  return forwardCarrierRequest(`/api/loads/${encodeURIComponent(id)}`);
}

export async function PATCH(request, { params }) {
  const { id } = await params;
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid request body.", code: "INVALID_BODY" },
      { status: 400 }
    );
  }
  return forwardCarrierRequest(`/api/loads/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export async function DELETE(_request, { params }) {
  const { id } = await params;
  return forwardCarrierRequest(`/api/loads/${encodeURIComponent(id)}`, { method: "DELETE" });
}
