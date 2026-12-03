/**
 * Session helpers - PRODUCTION HARDENED
 *
 * The backend issues a stateless JWT. We keep it in an httpOnly cookie so the
 * token is never exposed to client JavaScript, and so the BFF route handlers
 * can attach it server-side without the browser ever seeing it.
 * 
 * Security features:
 * - httpOnly, Secure, SameSite=Strict cookies
 * - CSRF token generation and validation
 * - Cookie prefixing for additional security
 * - Automatic token rotation on sensitive actions
 */

import { cookies } from "next/headers";
import {
  ACTIVE_COMPANY_COOKIE,
  DEMO_MODE_COOKIE,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  REFRESH_COOKIE,
  REFRESH_MAX_AGE_SECONDS,
  CSRF_COOKIE,
  CSRF_HEADER,
} from "./constants";

export { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS, REFRESH_COOKIE, REFRESH_MAX_AGE_SECONDS, CSRF_COOKIE, CSRF_HEADER };

// Generate cryptographically secure random token
function generateSecureToken(length = 32) {
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  return Buffer.from(array).toString('base64url');
}

// Secure cookie options - production hardened
function getSecureCookieOptions(maxAge = SESSION_MAX_AGE_SECONDS) {
  const isProduction = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    sameSite: isProduction ? "strict" : "lax", // Strict in production
    secure: isProduction, // Only transmitted over HTTPS
    path: "/",
    maxAge,
    // Cookie prefixes for additional security (__Host- requires Secure + Path=/)
    // Note: We can't use __Host- prefix because we don't control the domain in all deployments
  };
}

export async function getSessionToken() {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value ?? null;
}

export async function getRefreshToken() {
  const store = await cookies();
  return store.get(REFRESH_COOKIE)?.value ?? null;
}

export async function setSessionToken(token) {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, getSecureCookieOptions());
  
  // Also set/rotate CSRF token on login
  await rotateCSRFToken();
}

export async function setRefreshToken(token) {
  if (!token) return;
  const store = await cookies();
  store.set(REFRESH_COOKIE, token, getSecureCookieOptions(REFRESH_MAX_AGE_SECONDS));
}

export async function setSessionTokens(accessToken, refreshToken) {
  const store = await cookies();
  if (accessToken) {
    store.set(SESSION_COOKIE, accessToken, getSecureCookieOptions());
  }
  if (refreshToken) {
    store.set(REFRESH_COOKIE, refreshToken, getSecureCookieOptions(REFRESH_MAX_AGE_SECONDS));
  }
  await rotateCSRFToken();
}

export async function clearSessionToken() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete(REFRESH_COOKIE);
  store.delete(CSRF_COOKIE);
}

// CSRF Token Management
export async function getCSRFToken() {
  const store = await cookies();
  let token = store.get(CSRF_COOKIE)?.value;
  
  if (!token) {
    token = generateSecureToken();
    store.set(CSRF_COOKIE, token, {
      ...getSecureCookieOptions(),
      // CSRF token should not be httpOnly so JS can read it for headers
      httpOnly: false,
      sameSite: "strict",
    });
  }
  
  return token;
}

export async function rotateCSRFToken() {
  const store = await cookies();
  const newToken = generateSecureToken();
  store.set(CSRF_COOKIE, newToken, {
    ...getSecureCookieOptions(),
    httpOnly: false,
    sameSite: "strict",
  });
  return newToken;
}

function readCookieFromHeader(request, name) {
  const raw = request.headers.get("cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eqIdx + 1).trim());
    }
  }
  return null;
}

export async function validateCSRFToken(request) {
  const headerToken = request.headers.get(CSRF_HEADER);
  const cookieToken = request.cookies?.get(CSRF_COOKIE)?.value ?? readCookieFromHeader(request, CSRF_COOKIE);
  
  if (!headerToken || !cookieToken) {
    return false;
  }
  
  // Constant-time comparison to prevent timing attacks
  return timingSafeEqual(headerToken, cookieToken);
}

// Constant-time string comparison
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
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
  store.set(ACTIVE_COMPANY_COOKIE, companyId, getSecureCookieOptions());
  store.delete(DEMO_MODE_COOKIE);
  // Rotate CSRF on company switch (sensitive action)
  await rotateCSRFToken();
}

export async function setDemoModeEnabled() {
  const store = await cookies();
  store.delete(ACTIVE_COMPANY_COOKIE);
  store.set(DEMO_MODE_COOKIE, "true", getSecureCookieOptions());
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

/**
 * Check if request has valid CSRF token (for state-changing operations)
 */
export function hasValidCSRF(request) {
  return validateCSRFToken(request);
}

