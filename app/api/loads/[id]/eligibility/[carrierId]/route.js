import { forwardCarrierRequest } from "@/lib/carrier-bff";

export async function GET(_request, { params }) {
  const { id, carrierId } = await params;
  return forwardCarrierRequest(
    `/api/loads/${encodeURIComponent(id)}/eligibility/${encodeURIComponent(carrierId)}`
  );
}
