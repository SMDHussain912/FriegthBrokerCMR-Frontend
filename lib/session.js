/**
 * Session helpers.
 *
 * The backend issues a stateless JWT. We keep it in an httpOnly cookie so the
 * token is never exposed to client JavaScript, and so the BFF route handlers
 * can attach it server-side without the browser ever seeing it.
 */

import { cookies } from "next/headers";
import {
  ACTIVE_COMPANY_COOKIE,
  DEMO_MODE_COOKIE,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
} from "./constants";

export { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS };

export async function getSessionToken() {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value ?? null;
}

export async function setSessionToken(token) {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearSessionToken() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function getActiveCompanyId() {
  const store = await cookies();
  return store.get(ACTIVE_COMPANY_COOKIE)?.value ?? null;
}

export async function isDemoModeEnabled() {
  const store = await cookies();
  return store.get(DEMO_MODE_COOKIE)?.value === "true";
}

export async function setActiveCompanyId(companyId) {
  const store = await cookies();
  store.set(ACTIVE_COMPANY_COOKIE, companyId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  store.delete(DEMO_MODE_COOKIE);
}

export async function setDemoModeEnabled() {
  const store = await cookies();
  store.delete(ACTIVE_COMPANY_COOKIE);
  store.set(DEMO_MODE_COOKIE, "true", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearCompanyContext() {
  const store = await cookies();
  store.delete(ACTIVE_COMPANY_COOKIE);
  store.delete(DEMO_MODE_COOKIE);
}

/**
 * Optimistic check used by proxy.js. It only proves a cookie exists — the real
 * authorization decision always happens server-side against the backend.
 *
 * This helper is deliberately dependency-free so `proxy.js` does not need to
 * import `next/headers`.
 */
export function hasSessionCookie(request) {
  return Boolean(request.cookies.get(SESSION_COOKIE)?.value);
}

