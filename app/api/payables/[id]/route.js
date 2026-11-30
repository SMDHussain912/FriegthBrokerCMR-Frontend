import { itemHandlers } from "@/lib/tenant-bff";

export const { GET, PATCH } = itemHandlers({ resource: "payables", deleteEnabled: false });
