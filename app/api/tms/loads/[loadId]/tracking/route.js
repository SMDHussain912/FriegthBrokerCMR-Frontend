import { actionHandler } from "@/lib/tenant-bff";

export const PATCH = actionHandler({
  method: "PATCH",
  buildPath: ({ loadId }) => `/api/tms/loads/${encodeURIComponent(loadId)}/tracking`,
  fallback: "Could not update load tracking.",
});
