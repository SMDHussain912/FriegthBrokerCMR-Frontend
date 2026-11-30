import { actionHandler } from "@/lib/tenant-bff";

export const GET = actionHandler({
  method: "GET",
  buildPath: "/api/notifications/preferences",
  fallback: "Could not load notification preferences.",
});

export const PATCH = actionHandler({
  method: "PATCH",
  buildPath: "/api/notifications/preferences",
  fallback: "Could not update notification preferences.",
});
