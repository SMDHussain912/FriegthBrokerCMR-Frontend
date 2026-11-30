import { actionHandler } from "@/lib/tenant-bff";

export const POST = actionHandler({
  method: "POST",
  buildPath: ({ id }) => `/api/invoices/${encodeURIComponent(id)}/payment`,
  fallback: "Could not record invoice payment.",
});
