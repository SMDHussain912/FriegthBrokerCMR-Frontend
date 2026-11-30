"use client";

import { CSRF_COOKIE } from "@/lib/constants";

function readCookie(name) {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

/**
 * Returns the current CSRF token from the fbc_csrf cookie, or fetches a fresh
 * one from GET /api/auth/csrf if the cookie is not yet set.
 */
export async function getClientCsrfToken() {
  const existing = readCookie(CSRF_COOKIE);
  if (existing) {
    return existing;
  }

  const response = await fetch("/api/auth/csrf", {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (!response.ok) {
    return null;
  }

  const data = await response.json();
  return data?.csrfToken ?? readCookie(CSRF_COOKIE);
}
