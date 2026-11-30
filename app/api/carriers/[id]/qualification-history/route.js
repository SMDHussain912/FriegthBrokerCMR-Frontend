import { actionHandler } from "@/lib/tenant-bff";

export const GET = actionHandler({
  method: "GET",
  buildPath: ({ id }) => `/api/carriers/${encodeURIComponent(id)}/qualification-history`,
  fallback: "Could not load qualification history.",
});
