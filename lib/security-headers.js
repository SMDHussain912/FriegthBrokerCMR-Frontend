/**
 * Comprehensive Security Headers for Next.js Frontend
 * 
 * Implements defense-in-depth security headers following OWASP recommendations
 * and production-grade hardening for the FreightBrokerCMR frontend.
 */

import { NextResponse } from 'next/server';

// Generate a nonce for inline scripts/styles (CSP)
function generateNonce() {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return Buffer.from(array).toString('base64');
}

// Content Security Policy configuration
function buildCSP(nonce, isProduction) {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' ${isProduction ? '' : "'unsafe-eval'"}`,
    `style-src 'self' 'nonce-${nonce}' https://fonts.googleapis.com`,
    "img-src 'self' data: https:",
    "font-src 'self' https://fonts.gstatic.com",
    "connect-src 'self' https://freightbroker-backend.onrender.com https://*.vercel.app",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "media-src 'self'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ];

  if (isProduction) {
    directives.push("upgrade-insecure-requests");
    directives.push("block-all-mixed-content");
  }

  return directives.join('; ');
}

// Permissions Policy (formerly Feature Policy)
const PERMISSIONS_POLICY = [
  'accelerometer=()',
  'camera=()',
  'geolocation=()',
  'gyroscope=()',
  'magnetometer=()',
  'microphone=()',
  'payment=()',
  'usb=()',
  'interest-cohort=()',
].join(', ');

export function securityHeaders(request) {
  const response = NextResponse.next();
  const nonce = generateNonce();
  const isProduction = process.env.NODE_ENV === 'production';

  // Store nonce for use in components (via request headers)
  response.headers.set('x-nonce', nonce);

  // ===== CRITICAL SECURITY HEADERS =====

  // Prevent MIME type sniffing
  response.headers.set('X-Content-Type-Options', 'nosniff');

  // Prevent clickjacking
  response.headers.set('X-Frame-Options', 'DENY');

  // XSS Protection (legacy but still useful for older browsers)
  response.headers.set('X-XSS-Protection', '1; mode=block');

  // Referrer Policy - strict privacy
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');

  // Content Security Policy
  response.headers.set('Content-Security-Policy', buildCSP(nonce, isProduction));

  // Permissions Policy
  response.headers.set('Permissions-Policy', PERMISSIONS_POLICY);

  // ===== PRODUCTION-ONLY HARDENING =====
  if (isProduction) {
    // HSTS - Force HTTPS for 1 year + preload
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains; preload'
    );

    // Prevent caching of sensitive pages
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');

    // Cross-Origin policies
    response.headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
    response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    response.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  }

  // ===== ADDITIONAL HARDENING =====
  
  // Remove server fingerprinting
  response.headers.delete('X-Powered-By');
  response.headers.delete('Server');

  // DNS Prefetch Control
  response.headers.set('X-DNS-Prefetch-Control', 'off');

  // Expect-CT (Certificate Transparency)
  if (isProduction) {
    response.headers.set('Expect-CT', 'max-age=86400, enforce');
  }

  return response;
}

// Middleware-compatible export
export async function securityHeadersMiddleware(request) {
  const response = NextResponse.next();
  const nonce = generateNonce();
  const isProduction = process.env.NODE_ENV === 'production';

  response.headers.set('x-nonce', nonce);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-XSS-Protection', '1; mode=block');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Content-Security-Policy', buildCSP(nonce, isProduction));
  response.headers.set('Permissions-Policy', PERMISSIONS_POLICY);
  response.headers.delete('X-Powered-By');
  response.headers.delete('Server');
  response.headers.set('X-DNS-Prefetch-Control', 'off');

  if (isProduction) {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');
    response.headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
    response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    response.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
    response.headers.set('Expect-CT', 'max-age=86400, enforce');
  }

  return response;
}