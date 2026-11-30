import { actionHandler } from "@/lib/tenant-bff";

export const GET = actionHandler({
  method: "GET",
  buildPath: ({ loadId }) => `/api/workflow/loads/${encodeURIComponent(loadId)}/timeline`,
  fallback: "Could not load timeline.",
});
