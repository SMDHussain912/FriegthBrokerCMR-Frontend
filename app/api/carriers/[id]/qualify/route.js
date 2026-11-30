import { actionHandler } from "@/lib/tenant-bff";

export const POST = actionHandler({
  method: "POST",
  buildPath: ({ id }) => `/api/carriers/${encodeURIComponent(id)}/qualify`,
  fallback: "Could not run carrier qualification.",
});
