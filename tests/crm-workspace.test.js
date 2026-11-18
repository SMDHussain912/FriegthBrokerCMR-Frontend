import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

/**
 * Regression coverage for the CRM workspace shell.
 *
 * The workspace is the single company-scoped surface for shippers, contacts,
 * pipeline, quotes and rate agreements. These tests pin the parts that are easy
 * to break silently: the ARIA tablist wiring, tenant-scoped record rendering,
 * the empty state, and how backend rejections surface.
 */

const listCrm = vi.fn();
const createCrmRecord = vi.fn();
const updateCrmRecord = vi.fn();
const deleteCrmRecord = vi.fn();
const addCrmActivity = vi.fn();

vi.mock("@/lib/data", () => ({
  listCrm: (...args) => listCrm(...args),
  createCrmRecord: (...args) => createCrmRecord(...args),
  updateCrmRecord: (...args) => updateCrmRecord(...args),
  deleteCrmRecord: (...args) => deleteCrmRecord(...args),
  addCrmActivity: (...args) => addCrmActivity(...args),
  listStops: vi.fn(),
  createStop: vi.fn(),
  updateStop: vi.fn(),
  setStopStatus: vi.fn(),
  deleteStop: vi.fn(),
  listLoadEvents: vi.fn(),
  createLoadEvent: vi.fn(),
  updateLoadStatus: vi.fn(),
  listTenders: vi.fn(),
  createTender: vi.fn(),
  updateTender: vi.fn(),
  getLoadFinancials: vi.fn(),
  updateLoadFinancials: vi.fn(),
  getTmsDashboard: vi.fn(),
  getLoadReport: vi.fn(),
  listTmsActivity: vi.fn(),
}));

const { CrmWorkspace } = await import("@/components/crm-workspace");

const customers = [
  { _id: "cust-1", name: "Acme Foods", type: "shipper", email: "ops@acme.test", phone: "555-0100", status: "active" },
];

describe("CrmWorkspace", () => {
  beforeEach(() => {
    listCrm.mockReset();
    createCrmRecord.mockReset();
    updateCrmRecord.mockReset();
    deleteCrmRecord.mockReset();
    addCrmActivity.mockReset();
    listCrm.mockImplementation(async (resource) => {
      if (resource === "customers") return { success: true, count: customers.length, customers };
      return { success: true, count: 0, [`${resource}`]: [] };
    });
  });

  it("renders an accessible tablist with every CRM section", async () => {
    render(<CrmWorkspace />);

    const tablist = await screen.findByRole("tablist", { name: "CRM sections" });
    expect(tablist).toBeInTheDocument();

    for (const label of ["Customers", "Contacts", "Leads", "Opportunities", "Quotes", "Rate agreements"]) {
      expect(screen.getByRole("tab", { name: label })).toBeInTheDocument();
    }
  });

  it("loads company-scoped customers on mount", async () => {
    render(<CrmWorkspace />);

    await waitFor(() => expect(screen.getByText("Acme Foods")).toBeInTheDocument());
    expect(listCrm).toHaveBeenCalledWith("customers");
  });

  it("keeps exactly one tab selected and reports it through aria-selected", async () => {
    render(<CrmWorkspace />);
    const contacts = await screen.findByRole("tab", { name: "Contacts" });
    const customers = screen.getByRole("tab", { name: "Customers" });

    expect(customers).toHaveAttribute("aria-selected", "true");
    expect(contacts).toHaveAttribute("aria-selected", "false");

    fireEvent.click(contacts);

    await waitFor(() => expect(contacts).toHaveAttribute("aria-selected", "true"));
    expect(customers).toHaveAttribute("aria-selected", "false");
    expect(contacts).toHaveAttribute("tabindex", "0");
  });

  it("shows the empty state when a section has no records", async () => {
    render(<CrmWorkspace />);

    const leads = await screen.findByRole("tab", { name: "Leads" });
    fireEvent.click(leads);

    await waitFor(() => expect(screen.getByText("No leads yet")).toBeInTheDocument());
  });

  it("surfaces a backend rejection as an alert instead of blanking the workspace", async () => {
    listCrm.mockRejectedValue(new Error("Tenant access denied."));

    render(<CrmWorkspace />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Tenant access denied.");
  });

  it("creates a customer through the BFF and refreshes the list", async () => {
    createCrmRecord.mockResolvedValue({ success: true, customer: { _id: "cust-2", name: "New Shipper" } });

    render(<CrmWorkspace />);
    await waitFor(() => expect(screen.getByText("Acme Foods")).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: "New Shipper" } });
    fireEvent.click(screen.getByRole("button", { name: /Create customer/i }));

    await waitFor(() => expect(createCrmRecord).toHaveBeenCalledTimes(1));
    const [resource, payload] = createCrmRecord.mock.calls[0];
    expect(resource).toBe("customers");
    expect(payload).toMatchObject({ name: "New Shipper" });

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("customer created.")
    );
  });
});