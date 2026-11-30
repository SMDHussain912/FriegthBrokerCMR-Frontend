import { actionHandler } from "@/lib/tenant-bff";

export const PATCH = actionHandler({
  method: "PATCH",
  buildPath: ({ id }) => `/api/notifications/${encodeURIComponent(id)}/read`,
  fallback: "Could not mark notification read.",
});
