import { actionHandler } from "@/lib/tenant-bff";

export const GET = actionHandler({
  method: "GET",
  buildPath: ({ loadId }) => `/api/workflow/loads/${encodeURIComponent(loadId)}/eligible-carriers`,
  fallback: "Could not find eligible carriers.",
});
