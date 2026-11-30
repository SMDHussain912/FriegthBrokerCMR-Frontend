import { NextResponse } from "next/server";
import { getCarrierContext } from "@/lib/carrier-context.server";
import { errorResponse } from "@/lib/tenant-bff";

const API_BASE_URL = (process.env.BACKEND_API_URL ?? "http://localhost:5000").replace(/\/$/, "");

export async function GET(request) {
  try {
    const context = await getCarrierContext();
    const query = new URL(request.url).searchParams.toString();
    const suffix = query ? `?${query}` : "";

    const headers = new Headers();
    if (context.token) headers.set("Authorization", `Bearer ${context.token}`);
    if (context.companyId) headers.set("X-Company-Id", context.companyId);
    if (context.demoMode) headers.set("X-Demo-Mode", "true");

    const response = await fetch(`${API_BASE_URL}/api/financial/export${suffix}`, {
      headers,
      cache: "no-store",
    });

    const text = await response.text();
    if (!response.ok) {
      let body = null;
      try { body = JSON.parse(text); } catch { body = { error: text }; }
      return NextResponse.json(
        { success: false, error: body?.error || "Export failed.", code: body?.code },
        { status: response.status }
      );
    }

    return new NextResponse(text, {
      status: 200,
      headers: {
        "Content-Type": response.headers.get("content-type") || "text/csv; charset=utf-8",
        "Content-Disposition": response.headers.get("content-disposition") || 'attachment; filename="financial-export.csv"',
      },
    });
  } catch (error) {
    return errorResponse(error, "Could not export financial data.");
  }
}
