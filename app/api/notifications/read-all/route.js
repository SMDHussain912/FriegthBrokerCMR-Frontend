import { actionHandler } from "@/lib/tenant-bff";

export const POST = actionHandler({
  method: "POST",
  buildPath: "/api/notifications/read-all",
  fallback: "Could not mark notifications read.",
});
