import { actionHandler } from "@/lib/tenant-bff";

export const POST = actionHandler({
  method: "POST",
  buildPath: ({ id }) => `/api/expenses/${encodeURIComponent(id)}/payment`,
  fallback: "Could not record expense payment.",
});
