import Link from "next/link";
import { CarrierForm } from "@/components/carrier-form";
import { ErrorState } from "@/components/states";
import { Panel, PanelHeader } from "@/components/ui";
import { getCarrierCapabilities } from "@/lib/data.server";

export default async function NewCarrierPage() {
  let canCreate = false;
  let contextError = "";
  try {
    const capabilities = await getCarrierCapabilities();
    canCreate = capabilities.canCreate;
  } catch (error) {
    contextError = error.message;
  }
  if (!canCreate) {
    return (
      <Panel>
        <PanelHeader title="Create carrier" />
        <ErrorState
          title={contextError ? "Company context required" : "Carrier creation is not available"}
          description={contextError || "Switch to a company role with carrier creation permission."}
          action={<Link href="/dashboard/carriers" className="text-brand-300 hover:underline">Back to directory</Link>}
        />
      </Panel>
    );
  }
  return <div className="mx-auto max-w-4xl space-y-4"><PanelHeader title="Add carrier" description="Create a carrier record for the active company." action={<Link href="/dashboard/carriers" className="text-xs text-mist-400 hover:text-mist-100">Back to directory</Link>} /><CarrierForm /></div>;
}
