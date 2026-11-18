import { itemHandlers } from "@/lib/tenant-bff";

const handlers = itemHandlers({ resource: "crm/customers", deleteEnabled: true });

export const GET = handlers.GET;
export const PATCH = handlers.PATCH;
export const DELETE = handlers.DELETE;
