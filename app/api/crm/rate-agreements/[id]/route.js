import { itemHandlers } from "@/lib/tenant-bff";

const handlers = itemHandlers({ resource: "crm/rate-agreements", deleteEnabled: false });

export const GET = handlers.GET;
export const PATCH = handlers.PATCH;
