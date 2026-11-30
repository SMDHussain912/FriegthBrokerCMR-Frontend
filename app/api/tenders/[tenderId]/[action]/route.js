import { NextResponse } from "next/server";
import { actionHandler } from "@/lib/tenant-bff";

const ALLOWED_ACTIONS = new Set(["view", "accept", "reject", "counter", "withdraw", "accept-counter"]);

const forwardTenderAction = actionHandler({
  method: "POST",
  buildPath: ({ tenderId, action }) => `/api/tenders/${encodeURIComponent(tenderId)}/${action}`,
  fallback: "Could not process tender action.",
});

export async function POST(request, context) {
  const { action } = await context.params;
  if (!ALLOWED_ACTIONS.has(action)) {
    return NextResponse.json({ success: false, error: "Unsupported tender action.", code: "INVALID_ACTION" }, { status: 400 });
  }
  return forwardTenderAction(request, context);
}
