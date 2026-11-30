import { actionHandler } from "@/lib/tenant-bff";

export const POST = actionHandler({
  method: "POST",
  status: 201,
  buildPath: ({ loadId }) => `/api/workflow/loads/${encodeURIComponent(loadId)}/tender`,
  fallback: "Could not send tender.",
});
