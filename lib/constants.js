/**
 * Shared constants - PRODUCTION HARDENED
 *
 * Kept in a dependency-free module so that `proxy.js` can import the cookie
 * name without pulling `next/headers` into the proxy bundle.
 * 
 * Security: All cookies use 'fbc_' prefix for namespacing and easier CSP/config management.
 */

export const SESSION_COOKIE = "fbc_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 8; // 8 hours
export const REFRESH_COOKIE = "fbc_refresh";
export const REFRESH_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
export const ACTIVE_COMPANY_COOKIE = "fbc_active_company";
export const DEMO_MODE_COOKIE = "fbc_demo_mode";

// CSRF Protection
export const CSRF_COOKIE = "fbc_csrf";
export const CSRF_HEADER = "x-csrf-token";
export const CSRF_TOKEN_LENGTH = 32;

// Security Headers
export const SECURITY_HEADERS = {
  // HSTS max-age in seconds (1 year)
  HSTS_MAX_AGE: 31536000,
  // CSP nonce length
  CSP_NONCE_LENGTH: 16,
};

// Rate Limiting
export const RATE_LIMITS = {
  AUTH: { windowMs: 15 * 60 * 1000, max: 10 },      // 10 per 15 min
  API: { windowMs: 60 * 1000, max: 120 },           // 120 per minute
  SEARCH: { windowMs: 60 * 1000, max: 30 },         // 30 per minute
};
