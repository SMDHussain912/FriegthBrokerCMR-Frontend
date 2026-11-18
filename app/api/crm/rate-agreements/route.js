import { collectionHandlers } from "@/lib/tenant-bff";

const handlers = collectionHandlers({ resource: "crm/rate-agreements" });

export const GET = handlers.GET;
export const POST = handlers.POST;
