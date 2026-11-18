import { collectionHandlers } from "@/lib/tenant-bff";

const handlers = collectionHandlers({ resource: "crm/opportunities" });

export const GET = handlers.GET;
export const POST = handlers.POST;
