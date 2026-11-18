import { NextResponse } from "next/server";
import { forwardCarrierRequest } from "@/lib/carrier-bff";

export async function POST(request, { params }) {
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
  return forwardCarrierRequest(`/api/loads/${encodeURIComponent(id)}/assign`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}
