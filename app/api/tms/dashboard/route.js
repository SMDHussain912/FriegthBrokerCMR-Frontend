import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";
import { errorResponse } from "@/lib/tenant-bff";
import { getCarrierContext } from "@/lib/carrier-context.server";

export async function GET() {
  try {
    const context = await getCarrierContext();
    return NextResponse.json(await apiFetch("/api/tms/dashboard", context));
  } catch (error) {
    return errorResponse(error, "Could not load dashboard.");
  }
}
