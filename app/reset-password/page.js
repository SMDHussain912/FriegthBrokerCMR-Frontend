"use client";

import { AuthForm } from "@/components/auth-form";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getClientCsrfToken } from "@/lib/csrf-client";
import { CSRF_HEADER } from "@/lib/constants";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") || "";

  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);

    if (!token.trim()) {
      setError("Reset token is missing.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setPending(true);
    try {
      const csrfToken = await getClientCsrfToken();
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(csrfToken ? { [CSRF_HEADER]: csrfToken } : {}),
        },
        credentials: "include",
        body: JSON.stringify({ token: token.trim(), newPassword }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "Could not reset password.");
        setPending(false);
        return;
      }

      setDone(true);
      setTimeout(() => router.replace("/"), 1500);
    } catch {
      setError("Network error — could not reach the authentication service.");
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthForm onSubmit={handleSubmit} className="space-y-4">
      {!initialToken ? (
        <div>
          <label
            htmlFor="token"
            className="block text-[11px] font-medium uppercase tracking-[0.08em] text-mist-400"
          >
            Reset token
          </label>
          <input
            id="token"
            name="token"
            type="text"
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste reset token"
            className="mt-1.5 w-full rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-500 focus:border-brand-500 focus:outline-none"
          />
        </div>
      ) : null}

      <div>
        <label
          htmlFor="newPassword"
          className="block text-[11px] font-medium uppercase tracking-[0.08em] text-mist-400"
        >
          New password
        </label>
        <input
          id="newPassword"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="At least 12 characters"
          className="mt-1.5 w-full rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-500 focus:border-brand-500 focus:outline-none"
        />
      </div>

      <div>
        <label
          htmlFor="confirmPassword"
          className="block text-[11px] font-medium uppercase tracking-[0.08em] text-mist-400"
        >
          Confirm new password
        </label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Repeat new password"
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

      {done ? (
        <div
          role="status"
          className="animate-fade-in rounded-lg border border-pass-500/30 bg-pass-950/40 px-3 py-2 text-xs text-pass-300"
        >
          Password updated! Redirecting to sign in…
        </div>
      ) : null}

      <button
        type="submit"
        disabled={pending || done}
        className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-medium text-white transition-all duration-150 hover:bg-brand-500 active:scale-[0.98] disabled:opacity-60"
      >
        {pending ? "Updating…" : "Update password"}
      </button>
    </AuthForm>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-12">
      <div className="relative w-full max-w-sm animate-panel-in">
        <div className="mb-8 text-center">
          <div className="mb-5 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-brand-500/30 bg-brand-500/10 text-lg font-semibold text-brand-300">
            FB
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-mist-50">
            Choose a new password
          </h1>
          <p className="mt-1.5 text-sm text-mist-400">
            Must be 12+ chars with upper, lower, number &amp; symbol
          </p>
        </div>

        <div className="rounded-panel border border-ink-700 bg-ink-900/80 p-6 shadow-2xl backdrop-blur-sm">
          <Suspense fallback={<p className="text-xs text-mist-400">Loading reset form…</p>}>
            <ResetPasswordForm />
          </Suspense>

          <p className="mt-5 text-center text-xs text-mist-400">
            <Link href="/" className="font-medium text-brand-300 hover:text-brand-200">
              Back to sign in
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
