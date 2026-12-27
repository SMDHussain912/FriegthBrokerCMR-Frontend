/**
 * Comprehensive Security Headers for Next.js Frontend
 *
 * Implements defense-in-depth security headers following OWASP recommendations.
 */

import { NextResponse } from 'next/server';

function generateNonce() {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return Buffer.from(array).toString('base64');
}

function buildCSP(nonce, isProduction) {
  const connectSrc = isProduction
    ? "connect-src 'self'"
    : "connect-src 'self' ws: wss: http://localhost:*";

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' ${isProduction ? '' : "'unsafe-eval'"}`.trim(),
    `style-src 'self' 'nonce-${nonce}' https://fonts.googleapis.com`,
    "img-src 'self' data: https:",
    "font-src 'self' https://fonts.gstatic.com",
    connectSrc,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "media-src 'self'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ];

  if (isProduction) {
    directives.push('upgrade-insecure-requests');
    directives.push('block-all-mixed-content');
  }

  return directives.join('; ');
}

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
  const nonce = generateNonce();
  const isProduction = process.env.NODE_ENV === 'production';

  // Forward the nonce on request headers so Next.js Server Components can read and apply it.
  const requestHeaders = new Headers(request?.headers);
  const policy = buildCSP(nonce, isProduction);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', policy);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Content-Security-Policy', policy);
  response.headers.set('Permissions-Policy', PERMISSIONS_POLICY);
  response.headers.delete('X-Powered-By');
  response.headers.delete('Server');
  response.headers.set('X-DNS-Prefetch-Control', 'off');

  if (isProduction) {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains; preload'
    );
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');
    // Use credentialless so external images/fonts without CORP headers still load cleanly.
    response.headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
    response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    response.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  }

  return response;
}

export async function securityHeadersMiddleware(request) {
  return securityHeaders(request);
}
