"use client";

import { AuthForm } from "@/components/auth-form";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { bffFetch } from "@/lib/csrf-client";

function VerifyEmail() {
  const params = useSearchParams();
  const [token, setToken] = useState(params.get("token") || "");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  async function confirm(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await bffFetch("/api/auth/verify-email", {
        method: "POST", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({ token: token.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Verification failed.");
      setToken("");
      setDone(true);
    } catch (err) {
      setError(err.message || "Could not verify email.");
    } finally { setBusy(false); }
  }
  return <main className="mx-auto max-w-md space-y-6 px-6 py-20 text-mist-100">
    <h1 className="text-2xl font-semibold">{done ? "Email verified" : "Verify your email"}</h1>
    {done ? <p>You can now sign in and create a company.</p> :
      <AuthForm onSubmit={confirm} className="space-y-4">
        <p className="text-sm text-mist-300">Follow the link in your email or paste the verification token below.</p>
        <label className="block text-sm">Verification token
          <input className="mt-2 w-full rounded-lg border border-ink-600 bg-ink-850 p-3" required
            type="password" autoComplete="off" value={token} onChange={e=>setToken(e.target.value)} />
        </label>
        {error && <p role="alert" className="text-fail-400">{error}</p>}
        <button disabled={busy || !token.trim()} className="w-full rounded-lg bg-brand-600 p-3 disabled:opacity-50">{busy ? "Verifying…" : "Verify email"}</button>
      </AuthForm>}
    <Link className="block text-brand-300" href="/">Sign in</Link>
  </main>;
}

export default function VerificationPage() {
  return <Suspense fallback={<p>Loading verification…</p>}><VerifyEmail /></Suspense>;
}
