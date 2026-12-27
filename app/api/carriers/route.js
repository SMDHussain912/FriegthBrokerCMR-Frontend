import { validateCSRFToken } from "@/lib/session";
/**
 * BFF route: list carriers.
 *
 * The backend exposes `GET /api/carriers` publicly in demo mode, but the
 * browser must never talk to the backend directly — the BFF is the only
 * client-facing surface. Without this route, a client-side carrier refresh
 * returned 404 (see docs/PRODUCT_ROADMAP.md, finding 2.2).
 *
 * The session token is still attached when one is present: it is harmless for
 * a public endpoint and lets the route keep working unchanged if the backend
 * later requires authentication for carrier lists.
 */

import { forwardCarrierRequest } from "@/lib/carrier-bff";
import { NextResponse } from "next/server";

export async function GET(request) {
  // Forward only the filters the backend understands, so an unknown query
  // parameter cannot change the shape of the request the backend receives.
  const search = new URL(request.url).searchParams;
  const params = new URLSearchParams();
  for (const key of ["query", "status", "authorityStatus", "overallStatus", "safetyRating", "page", "limit", "sortBy", "sortOrder"]) {
    const value = search.get(key);
    if (value) params.set(key, value);
  }

  const suffix = params.toString() ? `?${params.toString()}` : "";
  return forwardCarrierRequest(`/api/carriers${suffix}`);
}

export async function POST(request) {
  if (!(await validateCSRFToken(request))) {
    return NextResponse.json({success:false,code:"CSRF_INVALID",error:"Refresh the page and try again."},{status:403});
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid request body.", code: "INVALID_BODY" },
      { status: 400 }
    );
  }
  return forwardCarrierRequest("/api/carriers", {
    method: "POST",
    body: JSON.stringify(body),
  }, 201);
}
