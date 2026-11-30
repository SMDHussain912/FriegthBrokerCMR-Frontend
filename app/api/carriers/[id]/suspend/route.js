import { actionHandler } from "@/lib/tenant-bff";

export const POST = actionHandler({
  method: "POST",
  buildPath: ({ id }) => `/api/carriers/${encodeURIComponent(id)}/suspend`,
  fallback: "Could not suspend carrier.",
});
