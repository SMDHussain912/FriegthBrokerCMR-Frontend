import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";
import { errorResponse } from "@/lib/tenant-bff";
import { getCarrierContext } from "@/lib/carrier-context.server";

// Operational exception queue — loads needing dispatch attention, scoped to the
// company resolved from the server session (never from the request).
export async function GET(request) {
  try {
    const context = await getCarrierContext();
    const query = new URL(request.url).searchParams.toString();
    const suffix = query ? `?${query}` : "";
    return NextResponse.json(await apiFetch(`/api/tms/exceptions${suffix}`, context));
  } catch (error) {
    return errorResponse(error, "Could not load the exception queue.");
  }
}