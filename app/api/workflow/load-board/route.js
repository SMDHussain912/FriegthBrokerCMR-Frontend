import { actionHandler } from "@/lib/tenant-bff";

export const GET = actionHandler({
  method: "GET",
  buildPath: "/api/workflow/load-board",
  fallback: "Could not load board.",
});
