import { NextResponse } from "next/server";
import { getCarrierContext } from "@/lib/carrier-context.server";
import { errorResponse } from "@/lib/tenant-bff";

const API_BASE_URL = (process.env.BACKEND_API_URL ?? "http://localhost:5000").replace(/\/$/, "");

export async function GET(_request, { params }) {
  try {
    const context = await getCarrierContext();
    const { id } = await params;

    const headers = new Headers();
    if (context.token) headers.set("Authorization", `Bearer ${context.token}`);
    if (context.companyId) headers.set("X-Company-Id", context.companyId);
    if (context.demoMode) headers.set("X-Demo-Mode", "true");

    const res = await fetch(`${API_BASE_URL}/api/loads/${encodeURIComponent(id)}/rate-confirmation.pdf`, {
      method: "GET",
      headers,
      cache: "no-store",
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "Failed to generate Rate Confirmation PDF" }));
      return NextResponse.json(err, { status: res.status });
    }

    const pdfBuffer = await res.arrayBuffer();
    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": res.headers.get("content-disposition") || `attachment; filename="rate-confirmation-${id}.pdf"`,
      },
    });
  } catch (error) {
    return errorResponse(error, "Failed to generate Rate Confirmation PDF.");
  }
}
