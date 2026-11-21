import { forwardCarrierRequest } from "@/lib/carrier-bff";

export async function GET(_request, { params }) {
  const { loadId, carrierId } = await params;
  return forwardCarrierRequest(
    `/api/loads/${encodeURIComponent(loadId)}/eligibility/${encodeURIComponent(carrierId)}`
  );
}
