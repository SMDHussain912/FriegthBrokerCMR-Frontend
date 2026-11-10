import { CarrierDirectory } from "@/components/carrier-directory";
import { getCarrierCapabilities } from "@/lib/data.server";

export default async function CarriersPage() {
  let capabilities = { canCreate: false, canManage: false, demoMode: false, companyId: null };
  try {
    capabilities = await getCarrierCapabilities();
  } catch {
    // The directory itself renders the specific missing-context/auth error.
  }
  return <CarrierDirectory {...capabilities} />;
}
