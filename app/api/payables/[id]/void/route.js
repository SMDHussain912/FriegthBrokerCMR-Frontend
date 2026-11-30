import { actionHandler } from "@/lib/tenant-bff";

export const PATCH = actionHandler({
  method: "PATCH",
  buildPath: ({ id }) => `/api/payables/${encodeURIComponent(id)}/void`,
  fallback: "Could not void payable.",
});
