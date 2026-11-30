"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Panel, PanelHeader, Chip } from "@/components/ui";

export function ComplianceReviewQueue({ companyId, demoMode = false }) {
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!companyId || demoMode || typeof fetch !== "function") return;
    let active = true;
    fetch("/api/carriers/compliance-review", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.reviewItems) setItems(data.reviewItems);
        if (active) setLoaded(true);
      })
      .catch(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, [companyId, demoMode]);

  if (!companyId || demoMode || (!loaded && items.length === 0) || items.length === 0) {
    return null;
  }

  return (
    <Panel>
      <PanelHeader
        title="Compliance review queue"
        description={`${items.length} carrier compliance flag${items.length === 1 ? "" : "s"} requiring attention.`}
      />
      <ul className="divide-y divide-ink-800 text-xs">
        {items.slice(0, 8).map((item, idx) => (
          <li key={`${item.carrierId || idx}-${item.category}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
            <div>
              <Link href={`/dashboard/carriers/${item.carrierId}`} className="font-medium text-brand-300 hover:underline">
                {item.legalName}
              </Link>
              <span className="ml-2 text-mist-400">· {item.summary || item.reason || item.category}</span>
            </div>
            <Chip tone={item.severity === "high" ? "fail" : "warn"}>{item.severity}</Chip>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
