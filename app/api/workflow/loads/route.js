import { actionHandler } from "@/lib/tenant-bff";

export const POST = actionHandler({
  method: "POST",
  status: 201,
  buildPath: "/api/workflow/loads",
  fallback: "Could not create workflow load.",
});
