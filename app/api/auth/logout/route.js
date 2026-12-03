/**
 * BFF route: sign out. Revokes backend session best-effort and clears cookies.
 */

import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";
import { clearCompanyContext, clearSessionToken, getRefreshToken, getSessionToken } from "@/lib/session";

export async function POST() {
  const [token, refreshToken] = await Promise.all([
    getSessionToken(),
    getRefreshToken(),
  ]);

  if (token) {
    try {
      await apiFetch("/api/auth/logout", {
        token,
        autoRefresh: false,
        init: {
          method: "POST",
          headers: refreshToken ? { Cookie: `refreshToken=${encodeURIComponent(refreshToken)}` } : {},
          body: JSON.stringify({}),
        },
      });
    } catch {
      // Best-effort revocation; always clear local cookies.
    }
  }

  await clearSessionToken();
  await clearCompanyContext();
  return NextResponse.json({ success: true });
}
