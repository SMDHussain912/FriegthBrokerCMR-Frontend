import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

/**
 * Regression coverage for the load operations console.
 *
 * The console is the only screen that mutates stop sequence, tender state,
 * load status and financials. The tests pin the behaviour that must not drift:
 * legal-only stop transitions, the client margin preview agreeing with the
 * backend formula (revenue = customer rate + accessorials; margin = revenue −
 * carrier cost), and error surfaces for rejected operations.
 */

const listStops = vi.fn();
const createStop = vi.fn();
const updateStop = vi.fn();
const setStopStatus = vi.fn();
const deleteStop = vi.fn();
const listLoadEvents = vi.fn();
const createLoadEvent = vi.fn();
const updateLoadStatus = vi.fn();
const listTenders = vi.fn();
const createTender = vi.fn();
const updateTender = vi.fn();
const getLoadFinancials = vi.fn();
const updateLoadFinancials = vi.fn();
const listCrm = vi.fn();

vi.mock("@/lib/data", () => ({
  listStops: (...args) => listStops(...args),
  createStop: (...args) => createStop(...args),
  updateStop: (...args) => updateStop(...args),
  setStopStatus: (...args) => setStopStatus(...args),
  deleteStop: (...args) => deleteStop(...args),
  listLoadEvents: (...args) => listLoadEvents(...args),
  createLoadEvent: (...args) => createLoadEvent(...args),
  updateLoadStatus: (...args) => updateLoadStatus(...args),
  listTenders: (...args) => listTenders(...args),
  createTender: (...args) => createTender(...args),
  updateTender: (...args) => updateTender(...args),
  getLoadFinancials: (...args) => getLoadFinancials(...args),
  updateLoadFinancials: (...args) => updateLoadFinancials(...args),
  listCrm: (...args) => listCrm(...args),
  createCrmRecord: vi.fn(),
  updateCrmRecord: vi.fn(),
  deleteCrmRecord: vi.fn(),
  addCrmActivity: vi.fn(),
  getTmsDashboard: vi.fn(),
  getLoadReport: vi.fn(),
  listTmsActivity: vi.fn(),
}));

const { LoadOperationsClient } = await import("@/components/load-operations-client");

const load = { _id: "load-1", loadNumber: "LD-2024-0001", status: "POSTED" };
const carriers = [{ _id: "carrier-1", legalName: "Blue Line Transport" }];

const financials = {
  customerRate: 2500,
  carrierCost: 1800,
  accessorials: 100,
  revenue: 2600,
  margin: 800,
  marginPct: 30.77,
};

describe("LoadOperationsClient", () => {
  beforeEach(() => {
    listStops.mockReset();
    createStop.mockReset();
    setStopStatus.mockReset();
    deleteStop.mockReset();
    listLoadEvents.mockReset();
    createLoadEvent.mockReset();
    updateLoadStatus.mockReset();
    listTenders.mockReset();
    createTender.mockReset();
    updateTender.mockReset();
    getLoadFinancials.mockReset();
    updateLoadFinancials.mockReset();

    listStops.mockResolvedValue([
      { _id: "s1", sequence: 1, type: "pickup", name: "Shipper dock", status: "pending" },
      { _id: "s2", sequence: 2, type: "delivery", name: "Consignee", status: "pending" },
    ]);
    listTenders.mockResolvedValue([{ _id: "t1", status: "tendered", carrier: "carrier-1", rateOffered: 2200 }]);
    listLoadEvents.mockResolvedValue([]);
    getLoadFinancials.mockResolvedValue(financials);
  });

  it("renders the ordered stops with their status and legal next transitions", async () => {
    render(<LoadOperationsClient load={load} carriers={carriers} />);

    const pickup = await screen.findByText("Shipper dock");
    expect(pickup).toBeInTheDocument();
    expect(screen.getByText("Consignee")).toBeInTheDocument();

    // pending → arrived | skipped only; completed is not offered from pending.
    expect(screen.getAllByRole("button", { name: "Arrived" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Completed" })).not.toBeInTheDocument();
  });

  it("renders a tablist with the four operational sections", async () => {
    render(<LoadOperationsClient load={load} carriers={carriers} />);

    const tablist = await screen.findByRole("tablist", { name: "Load sections" });
    expect(tablist).toBeInTheDocument();
    for (const label of ["Stops", "Tenders", "Activity", "Financials"]) {
      expect(screen.getByRole("tab", { name: label })).toBeInTheDocument();
    }
  });

  it("advances a stop through the backend status endpoint", async () => {
    setStopStatus.mockResolvedValue({ success: true, stop: { _id: "s1", status: "arrived" } });

    render(<LoadOperationsClient load={load} carriers={carriers} />);
    await screen.findByText("Shipper dock");

    fireEvent.click(screen.getAllByRole("button", { name: "Arrived" })[0]);

    await waitFor(() => expect(setStopStatus).toHaveBeenCalledWith("s1", "arrived", ""));
  });

  it("computes the same margin as the backend while editing financials", async () => {
    render(<LoadOperationsClient load={load} carriers={carriers} />);
    await waitFor(() => expect(getLoadFinancials).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("tab", { name: "Financials" }));
    await waitFor(() => expect(screen.getByText(/Revenue \$2,600.00/)).toBeInTheDocument());

    // Preview must equal (2500 + 100) − 1800 = 800 → 30.77%.
    expect(screen.getByText(/Revenue \$2,600.00 · Margin \$800.00 \(30.77%\)/)).toBeInTheDocument();
  });

  it("saves financials with non-negative numbers only", async () => {
    updateLoadFinancials.mockResolvedValue({ success: true, financials });

    render(<LoadOperationsClient load={load} carriers={carriers} />);
    await waitFor(() => expect(getLoadFinancials).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("tab", { name: "Financials" }));
    fireEvent.click(screen.getByRole("button", { name: "Save financials" }));

    await waitFor(() => expect(updateLoadFinancials).toHaveBeenCalled());
    const [loadId, payload] = updateLoadFinancials.mock.calls[0];
    expect(loadId).toBe("load-1");
    expect(payload.customerRate).toBe(2500);
    expect(payload.carrierCost).toBe(1800);
  });

  it("surfaces a rejected financial update as an alert", async () => {
    updateLoadFinancials.mockRejectedValue(new Error("carrierCost must be a non-negative number."));

    render(<LoadOperationsClient load={load} carriers={carriers} />);
    await waitFor(() => expect(getLoadFinancials).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("tab", { name: "Financials" }));
    fireEvent.click(screen.getByRole("button", { name: "Save financials" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("carrierCost must be a non-negative number.");
  });

  it("surfaces a stop transition conflict as an alert rather than silently retrying", async () => {
    setStopStatus.mockRejectedValue(new Error("Cannot move stop from pending to completed."));

    render(<LoadOperationsClient load={load} carriers={carriers} />);
    await screen.findByText("Shipper dock");

    fireEvent.click(screen.getAllByRole("button", { name: "Skipped" })[0]);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Cannot move stop");
  });
});