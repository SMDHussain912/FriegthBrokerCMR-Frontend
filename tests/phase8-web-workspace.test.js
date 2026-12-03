import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const apiFetch = vi.fn();
const getSessionToken = vi.fn();
const getActiveCompanyId = vi.fn();
const isDemoModeEnabled = vi.fn();

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    apiFetch: (...args) => apiFetch(...args),
  };
});

vi.mock("@/lib/session", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getSessionToken: (...args) => getSessionToken(...args),
    getActiveCompanyId: (...args) => getActiveCompanyId(...args),
    isDemoModeEnabled: (...args) => isDemoModeEnabled(...args),
  };
});

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard/finance",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }) => <a href={href} {...props}>{children}</a>,
}));

const { GET: getInvoices, POST: createInvoiceRoute } = await import("@/app/api/invoices/route");
const { POST: workflowCreateLoad } = await import("@/app/api/workflow/loads/route");
const { POST: workflowPod } = await import("@/app/api/workflow/loads/[loadId]/pod/route");
const { POST: tenderActionRoute } = await import("@/app/api/tenders/[tenderId]/[action]/route");
const { GET: getNotifications, POST: createNotificationRoute } = await import("@/app/api/notifications/route");
const { GET: getSecSettings } = await import("@/app/api/companies/[companyId]/security-settings/route");
const { DashboardNav } = await import("@/components/dashboard-nav");
const FinancePage = (await import("@/app/dashboard/finance/page")).default;
const NotificationsPage = (await import("@/app/dashboard/notifications/page")).default;
const ImportExportPage = (await import("@/app/dashboard/import-export/page")).default;

const req = (url, init = {}) => {
  const headers = new Headers(init.headers);
  const method = (init.method || "GET").toUpperCase();
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    if (!headers.has("cookie")) headers.set("cookie", "fbc_csrf=test-csrf-token");
    if (!headers.has("x-csrf-token")) headers.set("x-csrf-token", "test-csrf-token");
  }
  return new Request(url, { ...init, headers });
};

describe("Phase 8 BFF & Web Workspace", () => {
  beforeEach(() => {
    apiFetch.mockReset();
    getSessionToken.mockResolvedValue("tok-1");
    getActiveCompanyId.mockResolvedValue("a".repeat(24));
    isDemoModeEnabled.mockResolvedValue(false);
  });

  it("proxies finance, workflow, and notifications BFF endpoints with verified company context", async () => {
    apiFetch.mockResolvedValue({ success: true, invoices: [] });
    const invRes = await getInvoices(req("http://localhost/api/invoices?status=draft"));
    expect(invRes.status).toBe(200);
    expect(apiFetch).toHaveBeenCalledWith(
      "/api/invoices?status=draft",
      expect.objectContaining({ token: "tok-1", companyId: "a".repeat(24) })
    );

    apiFetch.mockResolvedValue({ success: true, load: { _id: "l1" } });
    const loadRes = await workflowCreateLoad(req("http://localhost/api/workflow/loads", {
      method: "POST",
      headers: { "x-idempotency-key": "idem-123" },
      body: JSON.stringify({ shipperName: "Acme" }),
    }));
    expect(loadRes.status).toBe(201);
    expect(apiFetch).toHaveBeenLastCalledWith(
      "/api/workflow/loads",
      expect.objectContaining({
        init: expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({ "X-Idempotency-Key": "idem-123" }),
        }),
      })
    );

    apiFetch.mockResolvedValue({ success: true });
    const podRes = await workflowPod(
      req("http://localhost/api/workflow/loads/l1/pod", { method: "POST", body: JSON.stringify({ signedBy: "Bob" }) }),
      { params: Promise.resolve({ loadId: "l1" }) }
    );
    expect(podRes.status).toBe(200);

    const badTenderAction = await tenderActionRoute(
      req("http://localhost/api/tenders/t1/hack", { method: "POST", body: "{}" }),
      { params: Promise.resolve({ tenderId: "t1", action: "hack" }) }
    );
    expect(badTenderAction.status).toBe(400);

    const secCross = await getSecSettings(
      req("http://localhost/api/companies/bbb/security-settings"),
      { params: Promise.resolve({ companyId: "b".repeat(24) }) }
    );
    expect(secCross.status).toBe(403);

    apiFetch.mockResolvedValue({ success: true, notifications: [] });
    const notifRes = await getNotifications(req("http://localhost/api/notifications"));
    expect(notifRes.status).toBe(200);
    expect(createInvoiceRoute).toBeTypeOf("function");
    expect(createNotificationRoute).toBeTypeOf("function");
  });

  it("exposes Phase 8 console links in DashboardNav", () => {
    render(<DashboardNav />);
    for (const label of ["Finance", "Reports", "Notifications", "Audit Log", "Import / Export", "Vetting Config"]) {
      expect(screen.getByRole("link", { name: new RegExp(label) })).toBeInTheDocument();
    }
  });

  it("renders Finance, Notifications, and Import/Export workspaces cleanly", async () => {
    global.fetch = vi.fn(async (url) => {
      const s = String(url);
      if (s.includes("/api/invoices")) return { ok: true, text: async () => JSON.stringify({ invoices: [{ _id: "i1", invoiceNumber: "INV-00001", status: "draft", amount: 3500, paidAmount: 0, customer: { name: "Acme" } }] }) };
      if (s.includes("/api/payables")) return { ok: true, text: async () => JSON.stringify({ payables: [] }) };
      if (s.includes("/api/expenses")) return { ok: true, text: async () => JSON.stringify({ expenses: [] }) };
      if (s.includes("/api/credit-notes")) return { ok: true, text: async () => JSON.stringify({ creditNotes: [] }) };
      if (s.includes("/api/notifications/preferences")) return { ok: true, text: async () => JSON.stringify({ preferences: { channels: { inApp: true, email: true, push: false }, expiryWarningDays: 30 } }) };
      if (s.includes("/api/notifications")) return { ok: true, text: async () => JSON.stringify({ notifications: [{ _id: "n1", title: "COI expiring", message: "Expires in 7d", isRead: false }] }) };
      return { ok: true, text: async () => JSON.stringify({}) };
    });

    render(<FinancePage />);
    await waitFor(() => {
      expect(screen.getByText("INV-00001")).toBeInTheDocument();
    });

    render(<NotificationsPage />);
    await waitFor(() => {
      expect(screen.getByText("COI expiring")).toBeInTheDocument();
    });

    render(<ImportExportPage />);
    expect(screen.getByText(/Batch CSV importer/i)).toBeInTheDocument();
  });
});
