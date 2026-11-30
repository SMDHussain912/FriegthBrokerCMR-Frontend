import { NextResponse } from "next/server";
import { getCarrierContext } from "@/lib/carrier-context.server";
import { errorResponse } from "@/lib/tenant-bff";

const API_BASE_URL = (process.env.BACKEND_API_URL ?? "http://localhost:5000").replace(/\/$/, "");

async function proxyFinance(request, { params }, method) {
  try {
    const context = await getCarrierContext();
    const { slug = [] } = await params;
    const subPath = slug.map(encodeURIComponent).join("/");
    const query = new URL(request.url).searchParams.toString();
    const suffix = query ? `?${query}` : "";

    const headers = new Headers();
    if (context.token) headers.set("Authorization", `Bearer ${context.token}`);
    if (context.companyId) headers.set("X-Company-Id", context.companyId);
    if (context.demoMode) headers.set("X-Demo-Mode", "true");

    let body;
    if (method !== "GET") {
      headers.set("Content-Type", "application/json");
      body = (await request.text()) || "{}";
    }

    const upstream = await fetch(`${API_BASE_URL}/api/finance/${subPath}${suffix}`, {
      method,
      headers,
      body,
      cache: "no-store",
    });

    const contentType = upstream.headers.get("content-type") || "";
    if (upstream.ok && (contentType.includes("text/plain") || contentType.includes("text/csv"))) {
      const text = await upstream.text();
      return new NextResponse(text, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Content-Disposition": upstream.headers.get("content-disposition") || 'attachment; filename="export.iif"',
        },
      });
    }

    const data = await upstream.json().catch(() => ({}));
    return NextResponse.json(data, { status: upstream.status });
  } catch (error) {
    return errorResponse(error, "Finance reporting request failed.");
  }
}

export const GET = (req, ctx) => proxyFinance(req, ctx, "GET");
export const POST = (req, ctx) => proxyFinance(req, ctx, "POST");
