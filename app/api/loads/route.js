import { NextResponse } from "next/server";
import { forwardCarrierRequest } from "@/lib/carrier-bff";

const ALLOWED_QUERY_PARAMS = ["status", "equipmentType", "page", "limit"];

export async function GET(request) {
  const url = new URL(request.url);
  const params = new URLSearchParams();
  for (const key of ALLOWED_QUERY_PARAMS) {
    const value = url.searchParams.get(key);
    if (value) params.set(key, value);
  }
  const suffix = params.toString() ? `?${params.toString()}` : "";
  return forwardCarrierRequest(`/api/loads${suffix}`);
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid request body.", code: "INVALID_BODY" },
      { status: 400 }
    );
  }
  return forwardCarrierRequest("/api/loads", {
    method: "POST",
    body: JSON.stringify(body),
  }, 201);
}
