import { actionHandler } from "@/lib/tenant-bff";

export const GET = actionHandler({
  method: "GET",
  buildPath: "/api/document-expiry/expiring",
  fallback: "Could not load expiring documents.",
});
