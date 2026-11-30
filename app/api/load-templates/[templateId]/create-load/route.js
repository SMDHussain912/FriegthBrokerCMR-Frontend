import { actionHandler } from "@/lib/tenant-bff";

export const POST = actionHandler({
  method: "POST",
  status: 201,
  buildPath: ({ templateId }) => `/api/load-templates/${encodeURIComponent(templateId)}/create-load`,
  fallback: "Could not create load from template.",
});
