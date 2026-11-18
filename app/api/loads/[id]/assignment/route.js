import { forwardCarrierRequest } from "@/lib/carrier-bff";

export async function GET(_request, { params }) {
  const { id } = await params;
  return forwardCarrierRequest(`/api/loads/${encodeURIComponent(id)}/assignment`);
}
