import { actionHandler } from "@/lib/tenant-bff";

export const GET = actionHandler({
  method: "GET",
  buildPath: ({ loadId }) => `/api/workflow/loads/${encodeURIComponent(loadId)}/profitability`,
  fallback: "Could not load profitability.",
});
