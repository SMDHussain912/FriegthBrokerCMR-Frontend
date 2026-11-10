"use client";
import { useEffect, useState } from "react";
import { Panel, PanelHeader } from "@/components/ui";
export default function BrokerageConfigurationPage() {
  const [configuration, setConfiguration] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    fetch("/api/loads/brokerage/configuration", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load brokerage configuration.");
        if (active) setConfiguration(result.configuration || {});
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      });
    return () => { active = false; };
  }, []);

  return (
    <Panel>
      <PanelHeader title="Brokerage configuration" />
      {error ? <p role="alert" className="px-5 py-4 text-sm text-fail-400">{error}</p> : null}
      {configuration ? (
        <pre className="overflow-x-auto px-5 py-4 text-xs text-mist-300">{JSON.stringify(configuration, null, 2)}</pre>
      ) : !error ? <p className="px-5 py-4 text-sm text-mist-500">Loading configuration...</p> : null}
    </Panel>
  );
}
