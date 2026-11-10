import { NextResponse } from "next/server";
import { apiFetch, ApiError } from "@/lib/api";
import { getSessionToken } from "@/lib/session";

async function forward(method, body) {
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json(
      { success: false, error: "Sign in to access brokerage configuration.", code: "AUTH_REQUIRED" },
      { status: 401 }
    );
  }

  try {
    const result = await apiFetch("/api/loads/brokerage/configuration", {
      token,
      init: body === undefined ? { method } : { method, body: JSON.stringify(body) },
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, error: error.message, code: error.code },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { success: false, error: "Unexpected error while accessing brokerage configuration." },
      { status: 500 }
    );
  }
}

export async function GET() {
  return forward("GET");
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
  return forward("PUT", body);
}