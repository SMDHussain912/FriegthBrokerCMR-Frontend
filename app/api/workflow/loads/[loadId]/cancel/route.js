import { actionHandler } from "@/lib/tenant-bff";

export const POST = actionHandler({
  method: "POST",
  buildPath: ({ loadId }) => `/api/workflow/loads/${encodeURIComponent(loadId)}/cancel`,
  fallback: "Could not cancel load.",
});
