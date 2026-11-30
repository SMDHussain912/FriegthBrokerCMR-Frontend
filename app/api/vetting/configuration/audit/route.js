import { actionHandler } from "@/lib/tenant-bff";

export const GET = actionHandler({
  method: "GET",
  buildPath: "/api/vetting/configuration/audit",
  fallback: "Could not load vetting audit history.",
});
