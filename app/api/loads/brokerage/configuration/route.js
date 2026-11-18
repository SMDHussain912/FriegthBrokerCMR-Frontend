import { NextResponse } from "next/server";
import { forwardCarrierRequest } from "@/lib/carrier-bff";

export async function GET() {
  return forwardCarrierRequest("/api/vetting/configuration");
}

export async function PUT(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid request body.", code: "INVALID_BODY" },
      { status: 400 }
    );
  }
  return forwardCarrierRequest("/api/vetting/configuration", {
    method: "PUT",
    body: JSON.stringify(body),
  });
}
