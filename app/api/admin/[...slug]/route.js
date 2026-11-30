import { NextResponse } from "next/server";
import { getCarrierContext } from "@/lib/carrier-context.server";
import { errorResponse } from "@/lib/tenant-bff";

const API_BASE_URL = (process.env.BACKEND_API_URL ?? "http://localhost:5000").replace(/\/$/, "");

async function proxyAdmin(request, { params }, method) {
  try {
    const context = await getCarrierContext();
    const { slug = [] } = await params;
    const subPath = slug.map(encodeURIComponent).join("/");
    const query = new URL(request.url).searchParams.toString();
    const suffix = query ? `?${query}` : "";
    const targetUrl = `${API_BASE_URL}/api/admin/${subPath}${suffix}`;

    const headers = new Headers();
    if (context.token) headers.set("Authorization", `Bearer ${context.token}`);
    if (context.companyId) headers.set("X-Company-Id", context.companyId);

    let body;
    if (method !== "GET" && method !== "DELETE") {
      headers.set("Content-Type", "application/json");
      const text = await request.text();
      body = text || "{}";
    }

    const upstream = await fetch(targetUrl, { method, headers, body, cache: "no-store" });
    const contentType = upstream.headers.get("content-type") || "";
    if (contentType.includes("text/csv")) {
      const text = await upstream.text();
      return new NextResponse(text, {
        status: upstream.status,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": upstream.headers.get("content-disposition") || 'attachment; filename="audit-logs.csv"',
        },
      });
    }
    const data = await upstream.json().catch(() => ({}));
    return NextResponse.json(data, { status: upstream.status });
  } catch (error) {
    return errorResponse(error, "Enterprise admin request failed.");
  }
}

export const GET = (req, ctx) => proxyAdmin(req, ctx, "GET");
export const POST = (req, ctx) => proxyAdmin(req, ctx, "POST");
export const PATCH = (req, ctx) => proxyAdmin(req, ctx, "PATCH");
export const DELETE = (req, ctx) => proxyAdmin(req, ctx, "DELETE");
