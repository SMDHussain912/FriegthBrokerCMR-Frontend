import { actionHandler } from "@/lib/tenant-bff";

export const PATCH = actionHandler({
  method: "PATCH",
  buildPath: ({ id }) => `/api/invoices/${encodeURIComponent(id)}/void`,
  fallback: "Could not void invoice.",
});
