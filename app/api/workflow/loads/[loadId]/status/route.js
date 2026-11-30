import { actionHandler } from "@/lib/tenant-bff";

export const PATCH = actionHandler({
  method: "PATCH",
  buildPath: ({ loadId }) => `/api/workflow/loads/${encodeURIComponent(loadId)}/status`,
  fallback: "Could not update load status.",
});
