import { itemHandlers } from "@/lib/tenant-bff";

export const { GET, PATCH } = itemHandlers({ resource: "credit-notes", deleteEnabled: false });
