import { itemHandlers } from "@/lib/tenant-bff";

export const { GET, PATCH } = itemHandlers({ resource: "invoices", deleteEnabled: false });
