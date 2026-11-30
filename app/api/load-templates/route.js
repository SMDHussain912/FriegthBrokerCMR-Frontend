import { collectionHandlers } from "@/lib/tenant-bff";

export const { GET, POST } = collectionHandlers({ resource: "load-templates" });
