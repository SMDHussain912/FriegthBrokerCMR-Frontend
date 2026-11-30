import { actionHandler } from "@/lib/tenant-bff";

export const POST = actionHandler({
  method: "POST",
  buildPath: ({ id }) => `/api/credit-notes/${encodeURIComponent(id)}/apply`,
  fallback: "Could not apply credit note.",
});
