import { actionHandler } from "@/lib/tenant-bff";

export const GET = actionHandler({
  method: "GET",
  buildPath: ({ templateId }) => `/api/load-templates/${encodeURIComponent(templateId)}`,
  fallback: "Could not load template.",
});

export const PUT = actionHandler({
  method: "PUT",
  buildPath: ({ templateId }) => `/api/load-templates/${encodeURIComponent(templateId)}`,
  fallback: "Could not update template.",
});

export const DELETE = actionHandler({
  method: "DELETE",
  buildPath: ({ templateId }) => `/api/load-templates/${encodeURIComponent(templateId)}`,
  fallback: "Could not delete template.",
});
