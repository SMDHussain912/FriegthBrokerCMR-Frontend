"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { bffFetch } from "@/lib/csrf-client";

export function ActiveCompanySwitcher() {
  const router = useRouter();
  const [companyId, setCompanyId] = useState("");
  const [demoMode, setDemoMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/companies/active", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not read company selection.");
        if (active) {
          setCompanyId(result.companyId || "");
          setDemoMode(Boolean(result.demoMode));
        }
      })
      .catch((error) => {
        if (active) setMessage(error.message);
      });
    return () => { active = false; };
  }, []);

  const selectContext = async (payload) => {
    setBusy(true);
    setMessage("");
    try {
      const response = await bffFetch("/api/companies/active", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update active company.");
      setCompanyId(result.companyId || "");
      setDemoMode(Boolean(result.demoMode));
      router.refresh();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Active company selection">
      <label className="sr-only" htmlFor="active-company-id">Active company ID</label>
      <input
        id="active-company-id"
        value={companyId}
        onChange={(event) => setCompanyId(event.target.value)}
        placeholder="24-character company ID"
        autoComplete="off"
        className="w-44 rounded-md border border-ink-700 bg-ink-950 px-2.5 py-1.5 text-xs text-mist-200 placeholder:text-mist-600 focus:border-brand-500 focus:outline-none"
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => selectContext({ companyId })}
        className="rounded-md border border-ink-700 bg-ink-850 px-2.5 py-1.5 text-xs font-medium text-mist-300 hover:bg-ink-700 disabled:opacity-50"
      >
        Use company
      </button>
      <button
        type="button"
        disabled={busy}
        aria-pressed={demoMode}
        onClick={() => selectContext({ demoMode: true })}
        className={`rounded-md border px-2.5 py-1.5 text-xs font-medium disabled:opacity-50 ${demoMode ? "border-brand-500/50 bg-brand-500/10 text-brand-300" : "border-ink-700 bg-ink-850 text-mist-300 hover:bg-ink-700"}`}
      >
        Demo
      </button>
      {message ? <span role="alert" className="w-full text-xs text-fail-400">{message}</span> : null}
    </div>
  );
}