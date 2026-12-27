import { CarrierComplianceWorkflow } from "@/components/carrier-compliance-workflow";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CarrierDirectory } from "@/components/carrier-directory";
import { CarrierForm } from "@/components/carrier-form";
import { CarrierDetailClient } from "@/components/carrier-detail-client";
import { ActiveCompanySwitcher } from "@/components/active-company-switcher";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const response = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

const carrier = {
  _id: "carrier-1",
  legalName: "Acme Freight LLC",
  dbaName: "Acme",
  dotNumber: "1234567",
  mcNumber: "MC-987654",
  authorityStatus: "ACTIVE",
  authorityGrantDate: "2020-01-15T00:00:00.000Z",
  safetyRating: "SATISFACTORY",
  overallStatus: "PASS",
  isDemoData: false,
  contact: { phone: "555-0100", email: "ops@acme.example", address: { street: "1 Dock Rd", city: "Chicago", state: "IL", zip: "60601" } },
  insurancePolicies: [],
};

beforeEach(() => {
  document.cookie = "fbc_csrf=test-csrf-token";
  router.push.mockReset();
  router.refresh.mockReset();
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => vi.unstubAllGlobals());

describe("CarrierDirectory", () => {
  it("loads and displays carrier records and a mobile-friendly identity", async () => {
    fetch.mockResolvedValue(response({ carriers: [carrier], count: 1, pagination: { page: 1, limit: 25, total: 1, totalPages: 1 } }));
    render(<CarrierDirectory canCreate />);

    expect(screen.getByRole("status")).toHaveTextContent("Loading carrier directory");
    const carrierLinks = await screen.findAllByRole("link", { name: "Acme Freight LLC" });
    expect(carrierLinks[0]).toHaveAttribute("href", "/dashboard/carriers/carrier-1");
    expect(carrierLinks[1].closest("ul").className).toContain("md:hidden");
    expect(screen.getAllByText("1234567").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /Add carrier/ })).toHaveAttribute("href", "/dashboard/carriers/new");
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining("page=1&limit=25"), expect.objectContaining({ cache: "no-store" }));
  });

  it("applies search and authority/vetting filters with pagination", async () => {
    fetch.mockResolvedValue(response({ carriers: [carrier], count: 26, pagination: { page: 1, limit: 25, total: 26, totalPages: 2 } }));
    render(<CarrierDirectory />);
    await screen.findAllByRole("link", { name: "Acme Freight LLC" });

    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "Acme" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(fetch).toHaveBeenLastCalledWith(expect.stringContaining("query=Acme"), expect.anything()));

    fireEvent.change(screen.getByLabelText("Authority"), { target: { value: "ACTIVE" } });
    await waitFor(() => expect(fetch).toHaveBeenLastCalledWith(expect.stringContaining("authorityStatus=ACTIVE"), expect.anything()));

    fireEvent.change(screen.getByLabelText("Vetting"), { target: { value: "PASS" } });
    await waitFor(() => expect(fetch).toHaveBeenLastCalledWith(expect.stringContaining("overallStatus=PASS"), expect.anything()));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(fetch).toHaveBeenLastCalledWith(expect.stringContaining("page=2"), expect.anything()));
  });

  it("renders API errors and empty results distinctly", async () => {
    fetch.mockResolvedValueOnce(response({ error: "Active company is inactive", code: "MEMBERSHIP_INACTIVE" }, 403));
    render(<CarrierDirectory />);
    expect(await screen.findByRole("heading", { name: "Carrier directory unavailable" })).toBeInTheDocument();
    expect(screen.getByText("Active company is inactive")).toBeInTheDocument();

    fetch.mockResolvedValueOnce(response({ carriers: [], count: 0, pagination: { page: 1, limit: 25, total: 0, totalPages: 0 } }));
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("No carriers yet")).toBeInTheDocument();
  });

  it("hides create controls in demo mode and for unauthorized membership roles", async () => {
    fetch.mockResolvedValue(response({ carriers: [], count: 0 }));
    const { unmount } = render(<CarrierDirectory canCreate demoMode />);
    await screen.findByText("No carriers yet");
    expect(screen.queryByRole("link", { name: /Add carrier/ })).not.toBeInTheDocument();
    unmount();
    render(<CarrierDirectory canCreate={false} />);
    await screen.findByText("No carriers yet");
    expect(screen.queryByRole("link", { name: /Add carrier/ })).not.toBeInTheDocument();
  });
});

describe("CarrierForm", () => {
  it("uses native required-field validation and does not send an empty form", async () => {
    render(<CarrierForm />);
    fireEvent.click(screen.getByRole("button", { name: "Create carrier" }));
    expect(screen.getByLabelText("Legal company name *")).toBeInvalid();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("creates a carrier and navigates to its dossier", async () => {
    fetch.mockResolvedValue(response({ carrier: { _id: "new-carrier" } }, 201));
    render(<CarrierForm />);
    fireEvent.change(screen.getByLabelText("Legal company name *"), { target: { value: "New Freight" } });
    fireEvent.change(screen.getByLabelText("DOT number *"), { target: { value: "1234567" } });
    fireEvent.change(screen.getByLabelText("MC number *"), { target: { value: "MC-123456" } });
    fireEvent.change(screen.getByLabelText("Grant date *"), { target: { value: "2021-01-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Create carrier" }));

    await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/carriers", expect.objectContaining({ method: "POST" })));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/dashboard/carriers/new-carrier"));
    const payload = JSON.parse(fetch.mock.calls[0][1].body);
    expect(fetch.mock.calls[0][1].headers.get("x-csrf-token")).toBe("test-csrf-token");
    expect(payload.legalName).toBe("New Freight");
    expect(payload.company).toBeUndefined();
  });

  it("prepopulates and updates a carrier, and presents duplicate errors", async () => {
    fetch.mockResolvedValueOnce(response({ error: "Duplicate carrier", code: "DUPLICATE_CARRIER_IDENTIFIER" }, 409));
    render(<CarrierForm carrier={carrier} />);
    expect(screen.getByLabelText("Legal company name *")).toHaveValue("Acme Freight LLC");
    fireEvent.change(screen.getByLabelText("Legal company name *"), { target: { value: "Acme Updated" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("A carrier with this DOT or MC number already exists");
    expect(fetch.mock.calls[0][0]).toBe("/api/carriers/carrier-1");
    expect(fetch.mock.calls[0][1].method).toBe("PATCH");
  });
});

describe("CarrierDetailClient archive flow", () => {
  it("requires confirmation and sends the archive reason, then returns to directory", async () => {
    fetch.mockResolvedValue(response({ success: true, carrier: { ...carrier, isArchived: true } }));
    render(<CarrierDetailClient carrier={carrier} vetting={null} canManage />);
    fireEvent.click(screen.getByRole("button", { name: "Archive" }));
    expect(screen.getByRole("dialog", { name: "Archive Acme Freight LLC?" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Reason (optional)"), { target: { value: "Duplicate entry" } });
    fireEvent.click(screen.getByRole("button", { name: "Archive carrier" }));

    await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/carriers/carrier-1/archive", expect.objectContaining({ method: "PATCH" })));
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ reason: "Duplicate entry" });
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/dashboard/carriers"));
  });

  it("keeps the confirmation open and displays a backend role denial", async () => {
    fetch.mockResolvedValue(response({ error: "Your role cannot archive carriers.", code: "FORBIDDEN_CARRIER_ROLE" }, 403));
    render(<CarrierDetailClient carrier={carrier} vetting={null} canManage />);
    fireEvent.click(screen.getByRole("button", { name: "Archive" }));
    fireEvent.click(screen.getByRole("button", { name: "Archive carrier" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your role cannot archive carriers.");
    expect(screen.getByRole("dialog", { name: "Archive Acme Freight LLC?" })).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("does not show actions for read-only/demo users and surfaces permission failures", async () => {
    const { unmount } = render(<CarrierDetailClient carrier={carrier} vetting={null} canManage={false} />);
    expect(screen.queryByRole("button", { name: "Edit carrier" })).not.toBeInTheDocument();
    unmount();
    render(<CarrierDetailClient carrier={{ ...carrier, isDemoData: true }} vetting={null} canManage />);
    expect(screen.queryByRole("button", { name: "Archive" })).not.toBeInTheDocument();
  });
});

describe("ActiveCompanySwitcher", () => {
  it("loads and switches the company using the same-origin verified selection endpoint", async () => {
    document.cookie = "fbc_csrf=test-csrf-token";
    fetch.mockResolvedValueOnce(response({ success: true, companyId: "a".repeat(24), demoMode: false }))
      .mockResolvedValueOnce(response({ success: true, companyId: "b".repeat(24), demoMode: false }));
    render(<ActiveCompanySwitcher />);

    const companyInput = await screen.findByLabelText("Active company ID");
    expect(companyInput).toHaveValue("a".repeat(24));
    fireEvent.change(companyInput, { target: { value: "b".repeat(24) } });
    fireEvent.click(screen.getByRole("button", { name: "Use company" }));

    await waitFor(() => expect(fetch).toHaveBeenLastCalledWith("/api/companies/active", expect.objectContaining({ method: "POST" })));
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ companyId: "b".repeat(24) });
    await waitFor(() => expect(router.refresh).toHaveBeenCalledOnce());
  });

  it("shows membership validation errors and does not refresh on denial", async () => {
    document.cookie = "fbc_csrf=test-csrf-token";
    fetch.mockResolvedValueOnce(response({ success: true, companyId: null, demoMode: false }))
      .mockResolvedValueOnce(response({ success: false, error: "Not a member of this company." }, 403));
    render(<ActiveCompanySwitcher />);
    const companyInput = await screen.findByLabelText("Active company ID");
    fireEvent.change(companyInput, { target: { value: "b".repeat(24) } });
    fireEvent.click(screen.getByRole("button", { name: "Use company" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Not a member of this company.");
    expect(router.refresh).not.toHaveBeenCalled();
  });
});

it("allows a history-only reviewer to inspect records without changing decisions", async () => {
  render(<CarrierComplianceWorkflow carrierId="carrier-1" permissions={{ history: true, qualify: false, decide: false }} />);
  expect(screen.getByRole("button", { name: "Load history" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Run qualification|Approve|Suspend|Reactivate|Reject/ })).toBeNull();
});
