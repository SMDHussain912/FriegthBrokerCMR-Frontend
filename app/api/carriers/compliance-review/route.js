import { actionHandler } from "@/lib/tenant-bff";

export const GET = actionHandler({
  method: "GET",
  buildPath: "/api/carriers/compliance-review",
  fallback: "Could not load compliance review queue.",
});
