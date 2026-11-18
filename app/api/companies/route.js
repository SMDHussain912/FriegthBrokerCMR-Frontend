import { NextResponse } from "next/server";
import { ApiError, apiFetch } from "@/lib/api";
import { getSessionToken } from "@/lib/session";

export async function GET() {
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ success: false, error: "Sign in required.", code: "AUTH_REQUIRED" }, { status: 401 });
  }
  try {
    const result = await apiFetch("/api/companies", { token });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ success: false, error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json({ success: false, error: "Could not load companies." }, { status: 500 });
  }
}

export async function POST(request) {
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ success: false, error: "Sign in required.", code: "AUTH_REQUIRED" }, { status: 401 });
  }
  let body;
  try { body = await request.json(); } catch {
    return NextResponse.json({ success: false, error: "Invalid request body.", code: "INVALID_BODY" }, { status: 400 });
  }
  try {
    const result = await apiFetch("/api/companies", { token, init: { method: "POST", body: JSON.stringify(body) } });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ success: false, error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json({ success: false, error: "Could not create company." }, { status: 500 });
  }
}
