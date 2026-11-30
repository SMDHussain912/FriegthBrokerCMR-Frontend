import { CarrierDirectory } from "@/components/carrier-directory";
import { ComplianceReviewQueue } from "@/components/compliance-review-queue";
import { getCarrierCapabilities } from "@/lib/data.server";

export default async function CarriersPage() {
  let capabilities = { canCreate: false, canManage: false, demoMode: false, companyId: null };
  try {
    capabilities = await getCarrierCapabilities();
  } catch {
    // The directory itself renders the specific missing-context/auth error.
  }
  return (
    <div className="space-y-6">
      <ComplianceReviewQueue companyId={capabilities.companyId} demoMode={capabilities.demoMode} />
      <CarrierDirectory {...capabilities} />
    </div>
  );
}
