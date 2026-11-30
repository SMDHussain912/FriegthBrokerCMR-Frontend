import { NextResponse } from "next/server";
import { getCarrierContext } from "@/lib/carrier-context.server";
import { errorResponse } from "@/lib/tenant-bff";

const API_BASE_URL = (process.env.BACKEND_API_URL ?? "http://localhost:5000").replace(/\/$/, "");

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const context = await getCarrierContext();
    const headers = new Headers();
    if (context.token) headers.set("Authorization", `Bearer ${context.token}`);
    if (context.companyId) headers.set("X-Company-Id", context.companyId);
    if (context.demoMode) headers.set("X-Demo-Mode", "true");

    const upstream = await fetch(`${API_BASE_URL}/api/realtime/events`, {
      method: "GET",
      headers,
      cache: "no-store",
      signal: request.signal,
    });

    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { success: false, error: "Unable to open real-time event stream." },
        { status: upstream.status || 502 }
      );
    }

    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    return errorResponse(error, "Unable to open real-time event stream.");
  }
}
