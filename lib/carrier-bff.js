import { NextResponse } from "next/server";
import { ApiError, apiFetch } from "@/lib/api";
import { getCarrierContext } from "@/lib/carrier-context.server";

export async function forwardCarrierRequest(path, init, responseStatus = 200) {
  try {
    const context = await getCarrierContext();
    const result = await apiFetch(path, { ...context, init });
    return NextResponse.json(result, { status: responseStatus });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, error: error.message, code: error.code },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { success: false, error: "Unexpected error while accessing carrier data." },
      { status: 500 }
    );
  }
}