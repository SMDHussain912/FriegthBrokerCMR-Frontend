import { NextResponse } from "next/server";
import { getCarrierContext } from "@/lib/carrier-context.server";
import { errorResponse } from "@/lib/tenant-bff";

const API_BASE_URL = (process.env.BACKEND_API_URL ?? "http://localhost:5000").replace(/\/$/, "");

async function proxyPortal(request, { params }, method) {
  try {
    const context = await getCarrierContext();
    const { slug = [] } = await params;
    const subPath = slug.map(encodeURIComponent).join("/");
    const query = new URL(request.url).searchParams.toString();
    const suffix = query ? `?${query}` : "";
    const targetUrl = `${API_BASE_URL}/api/carrier-portal/${subPath}${suffix}`;

    const headers = new Headers();
    if (context.token) headers.set("Authorization", `Bearer ${context.token}`);
    if (context.companyId) headers.set("X-Company-Id", context.companyId);
    if (context.demoMode) headers.set("X-Demo-Mode", "true");

    let body;
    if (method !== "GET" && method !== "DELETE") {
      const contentType = request.headers.get("content-type") || "";
      if (contentType.includes("multipart/form-data")) {
        body = await request.formData();
      } else {
        headers.set("Content-Type", "application/json");
        const text = await request.text();
        body = text || "{}";
      }
    }

    const upstream = await fetch(targetUrl, { method, headers, body, cache: "no-store" });
    const data = await upstream.json().catch(() => ({}));
    return NextResponse.json(data, { status: upstream.status });
  } catch (error) {
    return errorResponse(error, "Carrier portal request failed.");
  }
}

export const GET = (req, ctx) => proxyPortal(req, ctx, "GET");
export const POST = (req, ctx) => proxyPortal(req, ctx, "POST");
export const PATCH = (req, ctx) => proxyPortal(req, ctx, "PATCH");
