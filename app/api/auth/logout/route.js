/**
 * BFF route: sign out. Clears the session cookie.
 */

import { NextResponse } from "next/server";
import { clearCompanyContext, clearSessionToken } from "@/lib/session";

export async function POST() {
  await clearSessionToken();
  await clearCompanyContext();
  return NextResponse.json({ success: true });
}
