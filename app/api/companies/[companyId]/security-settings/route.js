import { actionHandler, ensureCompanyMatch } from "@/lib/tenant-bff";

export const GET = actionHandler({
  method: "GET",
  buildPath: ({ companyId }, context) => {
    ensureCompanyMatch(context, companyId);
    return `/api/companies/${encodeURIComponent(companyId)}/security-settings`;
  },
  fallback: "Could not load company security settings.",
});

export const PATCH = actionHandler({
  method: "PATCH",
  buildPath: ({ companyId }, context) => {
    ensureCompanyMatch(context, companyId);
    return `/api/companies/${encodeURIComponent(companyId)}/security-settings`;
  },
  fallback: "Could not update company security settings.",
});
