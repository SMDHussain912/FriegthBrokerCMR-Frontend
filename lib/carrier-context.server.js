import { ApiError } from "@/lib/api";
import {
  getActiveCompanyId,
  getSessionToken,
  isDemoModeEnabled,
} from "@/lib/session";

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

export async function getCarrierContext() {
  const [token, companyId, demoMode] = await Promise.all([
    getSessionToken(),
    getActiveCompanyId(),
    isDemoModeEnabled(),
  ]);

  if (companyId && !OBJECT_ID_PATTERN.test(companyId)) {
    throw new ApiError("The saved active company selection is invalid. Select a company again.", {
      status: 403,
      code: "INVALID_COMPANY_CONTEXT",
    });
  }
  if (companyId) return { token, companyId, demoMode: false };
  if (demoMode) return { token, companyId: null, demoMode: true };

  throw new ApiError("Select an active company or explicitly switch to demo mode.", {
    status: token ? 403 : 401,
    code: token ? "ACTIVE_COMPANY_REQUIRED" : "AUTH_REQUIRED",
  });
}