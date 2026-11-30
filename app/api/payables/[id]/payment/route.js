import { actionHandler } from "@/lib/tenant-bff";

export const POST = actionHandler({
  method: "POST",
  buildPath: ({ id }) => `/api/payables/${encodeURIComponent(id)}/payment`,
  fallback: "Could not record payable payment.",
});
