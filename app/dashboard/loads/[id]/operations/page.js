/**
 * Load operations route.
 *
 * Server shell: resolves the load and the company's carrier directory before
 * rendering the client operations console. Both reads use the verified active
 * company context, so an unknown or cross-tenant load renders as not found
 * without confirming that the identifier exists elsewhere.
 */

import { Panel, PanelHeader } from "@/components/ui";
import { ErrorState } from "@/components/states";
import { LoadOperationsClient } from "@/components/load-operations-client";
import { getLoadServer, listCarriersServer } from "@/lib/data.server";

export default async function LoadOperationsPage({ params }) {
  const { id } = await params;

  let load = null;
  let carriers = [];
  let error = null;

  try {
    load = await getLoadServer(id);
    carriers = await listCarriersServer();
  } catch (cause) {
    error = cause instanceof Error ? cause.message : "Could not load operations data.";
  }

  if (error || !load) {
    return (
      <Panel>
        <PanelHeader title="Load unavailable" />
        <ErrorState
          title="Load not found"
          description={`No load with ID ${id} is available in the active company.`}
        />
      </Panel>
    );
  }

  return <LoadOperationsClient load={load} carriers={carriers} />;
}