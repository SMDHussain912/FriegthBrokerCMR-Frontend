import { actionHandler } from "@/lib/tenant-bff";

export const GET = actionHandler({
  method: "GET",
  buildPath: "/api/tms/dispatch-board",
  fallback: "Could not load dispatch command center.",
});
