"use client";

import { AuthForm } from "@/components/auth-form";
import { useState } from "react";
import Link from "next/link";
import { getClientCsrfToken } from "@/lib/csrf-client";
import { CSRF_HEADER } from "@/lib/constants";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const [sentMessage, setSentMessage] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setSentMessage(null);
    setPending(true);

    try {
      const csrfToken = await getClientCsrfToken();
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(csrfToken ? { [CSRF_HEADER]: csrfToken } : {}),
        },
        credentials: "include",
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "Could not process reset request.");
        setPending(false);
        return;
      }

      setSentMessage(
        data?.message || "If an account exists for that email, password reset instructions have been sent."
      );
    } catch {
      setError("Network error — could not reach the authentication service.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-12">
      <div className="relative w-full max-w-sm animate-panel-in">
        <div className="mb-8 text-center">
          <div className="mb-5 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-brand-500/30 bg-brand-500/10 text-lg font-semibold text-brand-300">
            FB
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-mist-50">
            Reset your password
          </h1>
          <p className="mt-1.5 text-sm text-mist-400">
            Enter your account email to receive a reset link
          </p>
        </div>

        <div className="rounded-panel border border-ink-700 bg-ink-900/80 p-6 shadow-2xl backdrop-blur-sm">
          <AuthForm onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-[11px] font-medium uppercase tracking-[0.08em] text-mist-400"
              >
                Work email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@brokerage.com"
                className="mt-1.5 w-full rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-500 focus:border-brand-500 focus:outline-none"
              />
            </div>

            {error ? (
              <div
                role="alert"
                className="animate-fade-in rounded-lg border border-fail-500/30 bg-fail-950/60 px-3 py-2 text-xs text-fail-300"
              >
                {error}
              </div>
            ) : null}

            {sentMessage ? (
              <div
                role="status"
                className="animate-fade-in rounded-lg border border-pass-500/30 bg-pass-950/40 px-3 py-2 text-xs text-pass-300"
              >
                {sentMessage}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-medium text-white transition-all duration-150 hover:bg-brand-500 active:scale-[0.98] disabled:opacity-60"
            >
              {pending ? "Sending…" : "Send reset link"}
            </button>
          </AuthForm>

          <p className="mt-5 text-center text-xs text-mist-400">
            Remembered your password?{" "}
            <Link href="/" className="font-medium text-brand-300 hover:text-brand-200">
              Back to sign in
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
