import { actionHandler } from "@/lib/tenant-bff";

export const GET = actionHandler({
  method: "GET",
  buildPath: "/api/workflow/search",
  fallback: "Could not search loads.",
});
