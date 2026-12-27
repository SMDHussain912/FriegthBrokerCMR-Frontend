"use client";

import { AuthForm } from "@/components/auth-form";
import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getClientCsrfToken } from "@/lib/csrf-client";
import { CSRF_HEADER } from "@/lib/constants";

/**
 * Secure Login Form - Production Hardened
 * 
 * Security features:
 * - No hardcoded credentials
 * - Input sanitization
 * - Rate limit awareness
 * - Secure error handling (no info leakage)
 * - CSRF token support
 */
export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaSessionId, setMfaSessionId] = useState(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaMethod, setMfaMethod] = useState("totp");
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);
  const [rateLimited, setRateLimited] = useState(false);
  const [retryAfter, setRetryAfter] = useState(0);

  // Countdown timer for rate limiting
  useEffect(() => {
    if (rateLimited && retryAfter > 0) {
      const timer = setTimeout(() => setRetryAfter(r => r - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [rateLimited, retryAfter]);

  // Sanitize input - prevent injection
  const sanitizeInput = (input) => {
    return input
      .trim()
      .replace(/[<>]/g, '')
      .substring(0, 254);
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setPending(true);
    setRateLimited(false);

    const sanitizedEmail = sanitizeInput(email);
    const sanitizedPassword = password.trim();

    if (!sanitizedEmail || !sanitizedPassword) {
      setError("Email and password are required.");
      setPending(false);
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(sanitizedEmail)) {
      setError("Please enter a valid email address.");
      setPending(false);
      return;
    }

    try {
      const csrfToken = await getClientCsrfToken();
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(csrfToken ? { [CSRF_HEADER]: csrfToken } : {}),
        },
        body: JSON.stringify({ 
          email: sanitizedEmail, 
          password: sanitizedPassword 
        }),
        credentials: "include",
      });

      const body = await response.json();

      if (response.status === 429) {
        setRateLimited(true);
        const retry = parseInt(response.headers.get('Retry-After') || '900', 10);
        setRetryAfter(retry);
        setError("Too many attempts. Please wait before trying again.");
        setPending(false);
        return;
      }

      if (!response.ok) {
        setError(body?.error || "Sign in failed. Please check your credentials.");
        setPending(false);
        return;
      }

      if (body?.requiresMfa && body?.sessionId) {
        setMfaSessionId(body.sessionId);
        setMfaCode("");
        setPending(false);
        return;
      }

      router.replace(nextPath);
      router.refresh();
    } catch {
      setError("Unable to sign in. Please check your connection and try again.");
      setPending(false);
    }
  }

  async function handleMfaSubmit(event) {
    event.preventDefault();
    setError(null);
    setPending(true);
    const trimmedCode = mfaCode.trim();
    if (!trimmedCode) {
      setError("Please enter your verification code.");
      setPending(false);
      return;
    }

    try {
      const csrfToken = await getClientCsrfToken();
      const response = await fetch("/api/auth/mfa/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(csrfToken ? { [CSRF_HEADER]: csrfToken } : {}),
        },
        body: JSON.stringify({
          sessionId: mfaSessionId,
          code: trimmedCode,
          method: mfaMethod,
        }),
        credentials: "include",
      });
      const body = await response.json();

      if (response.status === 429) {
        setRateLimited(true);
        const retry = parseInt(response.headers.get("Retry-After") || "900", 10);
        setRetryAfter(retry);
        setError("Too many verification attempts. Please wait before trying again.");
        setPending(false);
        return;
      }

      if (!response.ok) {
        setError(body?.error || "Invalid verification code.");
        setPending(false);
        return;
      }

      router.replace(nextPath);
      router.refresh();
    } catch {
      setError("Unable to verify code. Please check your connection and try again.");
      setPending(false);
    }
  }

  if (mfaSessionId) {
    return (
      <AuthForm onSubmit={handleMfaSubmit} className="space-y-4" noValidate>
        <div>
          <h2 className="text-sm font-semibold text-mist-100">Two-factor authentication</h2>
          <p className="mt-1 text-xs text-mist-400">
            {mfaMethod === "totp"
              ? "Enter the 6-digit code from your authenticator app."
              : "Enter one of your single-use backup codes."}
          </p>
        </div>

        <div>
          <label
            htmlFor="mfa-code"
            className="block text-[11px] font-medium uppercase tracking-[0.08em] text-mist-400"
          >
            {mfaMethod === "totp" ? "Authenticator code" : "Backup code"}
          </label>
          <input
            id="mfa-code"
            name="code"
            type="text"
            inputMode={mfaMethod === "totp" ? "numeric" : "text"}
            autoComplete="one-time-code"
            required
            value={mfaCode}
            onChange={(event) => setMfaCode(event.target.value)}
            placeholder={mfaMethod === "totp" ? "123456" : "ABCD-EFGH"}
            disabled={pending || rateLimited}
            className="mt-2 w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2.5 text-sm text-mist-100 placeholder:text-mist-500 transition-colors focus:border-brand-500 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
          />
        </div>

        {error ? (
          <div
            id="login-error"
            role="alert"
            className="rounded-lg border border-fail-500/30 bg-fail-950/60 px-3 py-2.5 text-xs text-fail-400"
            aria-live="polite"
          >
            {rateLimited ? `${error} Retry in ${retryAfter}s.` : error}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={pending || rateLimited}
          className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-500 disabled:cursor-not-allowed disabled:opacity-60"
          aria-busy={pending}
        >
          {pending ? "Verifying…" : rateLimited ? `Wait ${retryAfter}s…` : "Verify and sign in"}
        </button>

        <div className="flex items-center justify-between pt-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setMfaMethod((prev) => (prev === "totp" ? "backup_code" : "totp"));
              setMfaCode("");
              setError(null);
            }}
            className="text-mist-400 underline decoration-dotted underline-offset-4 transition-colors hover:text-mist-200"
          >
            {mfaMethod === "totp" ? "Use a backup code" : "Use authenticator app"}
          </button>
          <button
            type="button"
            onClick={() => {
              setMfaSessionId(null);
              setMfaCode("");
              setError(null);
            }}
            className="text-mist-400 underline decoration-dotted underline-offset-4 transition-colors hover:text-mist-200"
          >
            Back to sign in
          </button>
        </div>
      </AuthForm>
    );
  }

  return (
    <AuthForm onSubmit={handleSubmit} className="space-y-4" noValidate>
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
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@brokerage.com"
          disabled={pending || rateLimited}
          className="mt-2 w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2.5 text-sm text-mist-100 placeholder:text-mist-500 transition-colors focus:border-brand-500 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
          aria-describedby={error ? "login-error" : undefined}
        />
      </div>

      <div>
        <label
          htmlFor="password"
          className="block text-[11px] font-medium uppercase tracking-[0.08em] text-mist-400"
        >
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="••••••••••••"
          disabled={pending || rateLimited}
          className="mt-2 w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2.5 text-sm text-mist-100 placeholder:text-mist-500 transition-colors focus:border-brand-500 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
          aria-describedby={error ? "login-error" : undefined}
        />
      </div>

      {error ? (
        <div
          id="login-error"
          role="alert"
          className="rounded-lg border border-fail-500/30 bg-fail-950/60 px-3 py-2.5 text-xs text-fail-400"
          aria-live="polite"
        >
          {rateLimited ? (
            <>
              {error} Retry in {retryAfter}s.
            </>
          ) : (
            error
          )}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={pending || rateLimited}
        className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-500 disabled:cursor-not-allowed disabled:opacity-60"
        aria-busy={pending}
      >
        {pending ? "Verifying…" : rateLimited ? `Wait ${retryAfter}s…` : "Sign in to the console"}
      </button>

      <div className="flex items-center justify-between pt-1 text-xs">
        <a
          href="/signup"
          className="text-mist-400 underline decoration-dotted underline-offset-4 transition-colors hover:text-mist-200"
        >
          Create an account
        </a>
        <a
          href="/forgot-password"
          className="text-mist-400 underline decoration-dotted underline-offset-4 transition-colors hover:text-mist-200"
        >
          Forgot password?
        </a>
      </div>
    </AuthForm>
  );
}
