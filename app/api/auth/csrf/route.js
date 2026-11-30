import { NextResponse } from "next/server";
import { getCSRFToken } from "@/lib/session";

/**
 * GET /api/auth/csrf
 * Ensures the double-submit CSRF cookie is set and returns the token
 * so client forms can send it in the x-csrf-token header.
 */
export async function GET() {
  const csrfToken = await getCSRFToken();
  return NextResponse.json({ csrfToken }, { status: 200 });
}
