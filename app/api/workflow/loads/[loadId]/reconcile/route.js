import { actionHandler } from "@/lib/tenant-bff";

export const POST = actionHandler({
  method: "POST",
  buildPath: ({ loadId }) => `/api/workflow/loads/${encodeURIComponent(loadId)}/reconcile`,
  fallback: "Could not reconcile load.",
});
