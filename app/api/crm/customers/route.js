import { collectionHandlers } from "@/lib/tenant-bff";

const handlers = collectionHandlers({ resource: "crm/customers" });

export const GET = handlers.GET;
export const POST = handlers.POST;
