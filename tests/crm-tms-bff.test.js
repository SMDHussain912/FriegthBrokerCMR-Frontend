import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Contract tests for the CRM + TMS BFF routes.
 *
 * Every tenant route resolves the active company from the server-side session
 * (never from a client-supplied header) and forwards that verified context to
 * the backend. `apiFetch` and the session module are mocked so the assertions
 * cover the BFF contract only — backend paths, forwarded method/body, status
 * mapping — without a running backend or a real cookie jar.
 */

const apiFetch = vi.fn();
const getSessionToken = vi.fn();
const getActiveCompanyId = vi.fn();
const isDemoModeEnabled = vi.fn();

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, apiFetch: (...args) => apiFetch(...args) };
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

const { GET: getCustomers, POST: createCustomer } = await import("@/app/api/crm/customers/route");
const { PATCH: updateCustomer, DELETE: deleteCustomer } = await import("@/app/api/crm/customers/[id]/route");
const { GET: getContacts } = await import("@/app/api/crm/contacts/route");
const { POST: addCommunication } = await import("@/app/api/crm/contacts/[id]/communications/route");
const { GET: getQuotes, POST: createQuote } = await import("@/app/api/crm/quotes/route");
const { GET: getRateAgreements } = await import("@/app/api/crm/rate-agreements/route");
const { GET: getTmsDashboard } = await import("@/app/api/tms/dashboard/route");
const { GET: getLoadReport } = await import("@/app/api/tms/reports/loads/route");
const { GET: getStops, POST: createStop } = await import("@/app/api/tms/loads/[loadId]/stops/route");
const { POST: setStopStatus } = await import("@/app/api/tms/stops/[stopId]/status/route");
const { GET: getEvents, POST: createEvent } = await import("@/app/api/tms/loads/[loadId]/events/route");
const { GET: getTenders, POST: createTender } = await import("@/app/api/tms/loads/[loadId]/tenders/route");
const { PATCH: updateTender } = await import("@/app/api/tms/tenders/[tenderId]/route");
const { GET: getFinancials, PUT: putFinancials } = await import("@/app/api/tms/loads/[loadId]/financials/route");
const { GET: getActivity } = await import("@/app/api/tms/activity/route");
const { GET: getExceptions } = await import("@/app/api/tms/exceptions/route");
const { GET: getLoads } = await import("@/app/api/loads/route");

const request = (url, init = {}) => {
  const headers = new Headers(init.headers);
  const method = (init.method || "GET").toUpperCase();
  if (!init.skipCsrf && ["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    if (!headers.has("cookie")) headers.set("cookie", "fbc_csrf=test-csrf-token");
    if (!headers.has("x-csrf-token")) headers.set("x-csrf-token", "test-csrf-token");
  }
  return new Request(url, { ...init, headers });
};

const jsonBody = (body, init) => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
  ...init,
});

const params = (value) => ({ params: Promise.resolve(value) });

/** The (path, context) pair the BFF handed to the backend on the last call. */
const lastBackendCall = () => {
  const [path, context] = apiFetch.mock.calls[apiFetch.mock.calls.length - 1];
  return { path, context };
};

const firstBackendCall = () => {
  const [path, context] = apiFetch.mock.calls[0];
  return { path, context };
};

const expectVerifiedContext = () => {
  const { context } = lastBackendCall();
  expect(context).toMatchObject({ companyId: "a".repeat(24), token: "token-abc", demoMode: false });
};

beforeEach(() => {
  apiFetch.mockReset();
  getSessionToken.mockReset();
  getActiveCompanyId.mockReset();
  isDemoModeEnabled.mockReset();
  getSessionToken.mockResolvedValue("token-abc");
  getActiveCompanyId.mockResolvedValue("a".repeat(24));
  isDemoModeEnabled.mockResolvedValue(false);
});

describe("CRM BFF routes", () => {
  it("rejects unauthenticated CRM requests with 401", async () => {
    getSessionToken.mockResolvedValue(null);
    getActiveCompanyId.mockResolvedValue(null);

    const response = await getCustomers(request("http://localhost:3000/api/crm/customers"));

    expect(response.status).toBe(401);
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("returns the customer list for the verified company", async () => {
    apiFetch.mockResolvedValue({ success: true, count: 1, customers: [{ _id: "cust-1" }] });

    const response = await getCustomers(request("http://localhost:3000/api/crm/customers?status=active"));

    expect(response.status).toBe(200);
    expect(firstBackendCall().path).toBe("/api/crm/customers?status=active");
    expectVerifiedContext();
  });

  it("ignores a client-supplied company header and keeps the session company", async () => {
    apiFetch.mockResolvedValue({ success: true, count: 0, customers: [] });

    const response = await getCustomers(
      request("http://localhost:3000/api/crm/customers", { headers: { "x-company-id": "z".repeat(24) } })
    );

    expect(response.status).toBe(200);
    expectVerifiedContext();
  });

  it("rejects a mutation without a CSRF token with 403 CSRF_INVALID", async () => {
    const response = await createCustomer(
      request("http://localhost:3000/api/crm/customers", jsonBody({ name: "Acme" }, { skipCsrf: true }))
    );

    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.code).toBe("CSRF_INVALID");
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("refuses to widen scope to a client-supplied company on write", async () => {
    apiFetch.mockResolvedValue({ success: true, customer: { _id: "cust-2" } });

    const response = await createCustomer(
      request(
        "http://localhost:3000/api/crm/customers",
        jsonBody({ name: "Acme" }, { headers: { "x-company-id": "z".repeat(24) } })
      )
    );

    expect(response.status).toBe(201);
    // The header is never consulted: the request is still scoped to the session company.
    expectVerifiedContext();
  });

  it("forwards the payload body when creating a record", async () => {
    apiFetch.mockResolvedValue({ success: true, customer: { _id: "cust-1", name: "Acme" } });

    const response = await createCustomer(
      request("http://localhost:3000/api/crm/customers", jsonBody({ name: "Acme", type: "shipper" }))
    );

    expect(response.status).toBe(201);
    const { path, context } = firstBackendCall();
    expect(path).toBe("/api/crm/customers");
    expect(context.init.method).toBe("POST");
    expect(JSON.parse(context.init.body)).toEqual({ name: "Acme", type: "shipper" });
  });

  it("rejects a malformed JSON body as 400", async () => {
    const response = await createCustomer(
      request("http://localhost:3000/api/crm/customers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{not json",
      })
    );

    expect(response.status).toBe(400);
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("surfaces a backend tenant violation as 403", async () => {
    apiFetch.mockRejectedValue(
      Object.assign(new Error("Tenant access denied."), { status: 403, code: "FORBIDDEN_TENANT_ACCESS" })
    );

    const response = await updateCustomer(
      request("http://localhost:3000/api/crm/customers/cust-9", jsonBody({ name: "Nope" }, { method: "PATCH" })),
      params({ id: "cust-9" })
    );

    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.error).toBeDefined();
  });

  it("maps backend validation failures to 400", async () => {
    apiFetch.mockRejectedValue(
      Object.assign(new Error("Invalid amount."), { status: 400, code: "INVALID_AMOUNT" })
    );

    const response = await deleteCustomer(
      request("http://localhost:3000/api/crm/customers/cust-1", { method: "DELETE" }),
      params({ id: "cust-1" })
    );

    expect(response.status).toBe(400);
    const { context } = firstBackendCall();
    expect(context.init.method).toBe("DELETE");
  });

  it("returns an empty contact collection rather than a 404", async () => {
    apiFetch.mockResolvedValue({ success: true, count: 0, contacts: [] });

    const response = await getContacts(request("http://localhost:3000/api/crm/contacts"));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.contacts).toEqual([]);
  });

  it("records a communication against the contact id in the path", async () => {
    apiFetch.mockResolvedValue({ success: true, communication: { _id: "comm-1" } });

    const response = await addCommunication(
      request("http://localhost:3000/api/crm/contacts/contact-7/communications", jsonBody({ type: "call", subject: "Intro call" })),
      params({ id: "contact-7" })
    );

    expect(response.status).toBe(201);
    const { path, context } = firstBackendCall();
    expect(path).toBe("/api/crm/contacts/contact-7/communications");
    expect(context.init.method).toBe("POST");
  });

  it("creates a quote with line items", async () => {
    apiFetch.mockResolvedValue({ success: true, quote: { _id: "q-1" } });

    const response = await createQuote(
      request(
        "http://localhost:3000/api/crm/quotes",
        jsonBody({ customer: "cust-1", lineItems: [{ description: "Lane", quantity: 1, rate: 1800 }] })
      )
    );

    expect(response.status).toBe(201);
    const { context } = firstBackendCall();
    expect(JSON.parse(context.init.body).lineItems[0].rate).toBe(1800);
  });

  it("exposes the quote and rate agreement collections", async () => {
    apiFetch.mockResolvedValueOnce({ success: true, count: 0, quotes: [] });
    apiFetch.mockResolvedValueOnce({ success: true, count: 0, rateAgreements: [] });

    const quotes = await getQuotes(request("http://localhost:3000/api/crm/quotes"));
    const agreements = await getRateAgreements(request("http://localhost:3000/api/crm/rate-agreements"));

    expect(quotes.status).toBe(200);
    expect(agreements.status).toBe(200);
  });
});

describe("TMS BFF routes", () => {
  it("returns the exception queue scoped to the verified company", async () => {
    apiFetch.mockResolvedValue({
      success: true,
      count: 1,
      exceptions: [{ id: "e1", kind: "exception", reason: "exception", loadId: "load-1", loadNumber: "LD-2024-0001" }],
    });

    const response = await getExceptions(request("http://localhost:3000/api/tms/exceptions"));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.exceptions[0].reason).toBe("exception");
    expect(firstBackendCall().path).toBe("/api/tms/exceptions");
    expectVerifiedContext();
  });

  it("maps a queue authorization failure to 403", async () => {
    apiFetch.mockRejectedValue(Object.assign(new Error("Tenant access denied."), { status: 403, code: "FORBIDDEN_TENANT_ACCESS" }));

    const response = await getExceptions(request("http://localhost:3000/api/tms/exceptions"));

    expect(response.status).toBe(403);
  });

  it("forwards load pagination and status filters to the backend", async () => {
    apiFetch.mockResolvedValue({ success: true, count: 30, loads: [], pagination: { page: 2, limit: 25, total: 30, totalPages: 2 } });

    const response = await getLoads(request("http://localhost:3000/api/loads?page=2&limit=25&status=POSTED"));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.pagination.totalPages).toBe(2);
    expect(firstBackendCall().path).toBe("/api/loads?status=POSTED&page=2&limit=25");
  });

  it("rejects unauthenticated TMS requests with 401", async () => {
    getSessionToken.mockResolvedValue(null);
    getActiveCompanyId.mockResolvedValue(null);

    const response = await getTmsDashboard(request("http://localhost:3000/api/tms/dashboard"));

    expect(response.status).toBe(401);
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("returns the operations dashboard for the active company", async () => {
    apiFetch.mockResolvedValue({
      success: true,
      summary: { totalLoads: 4, revenue: 9000, cost: 6000, margin: 3000, marginPct: 33.33 },
    });

    const response = await getTmsDashboard(request("http://localhost:3000/api/tms/dashboard"));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.summary.totalLoads).toBe(4);
    expect(firstBackendCall().path).toBe("/api/tms/dashboard");
    expectVerifiedContext();
  });

  it("forwards the report date range as query parameters", async () => {
    apiFetch.mockResolvedValue({ success: true, count: 0, totals: {}, loads: [] });

    const response = await getLoadReport(
      request("http://localhost:3000/api/tms/reports/loads?from=2024-01-01&to=2024-01-31&status=DELIVERED")
    );

    expect(response.status).toBe(200);
    expect(firstBackendCall().path).toBe("/api/tms/reports/loads?from=2024-01-01&to=2024-01-31&status=DELIVERED");
  });

  it("returns a load's stops", async () => {
    apiFetch.mockResolvedValue({ success: true, count: 1, stops: [{ _id: "s1", sequence: 1 }] });

    const response = await getStops(new Request("http://localhost:3000/api/tms/loads/load-1/stops"), params({ loadId: "load-1" }));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.stops).toHaveLength(1);
    expect(firstBackendCall().path).toBe("/api/tms/loads/load-1/stops");
  });

  it("creates a stop against the load id in the path", async () => {
    apiFetch.mockResolvedValue({ success: true, stop: { _id: "s2", sequence: 2 } });

    const response = await createStop(
      request("http://localhost:3000/api/tms/loads/load-1/stops", jsonBody({ sequence: 2, type: "delivery" })),
      params({ loadId: "load-1" })
    );

    expect(response.status).toBe(201);
    const { path, context } = firstBackendCall();
    expect(path).toBe("/api/tms/loads/load-1/stops");
    expect(context.init.method).toBe("POST");
  });

  it("maps a stop sequence conflict to 409", async () => {
    apiFetch.mockRejectedValue(
      Object.assign(new Error("Stop 1 exists."), { status: 409, code: "STOP_SEQUENCE_CONFLICT" })
    );

    const response = await createStop(
      request("http://localhost:3000/api/tms/loads/load-1/stops", jsonBody({ sequence: 1 })),
      params({ loadId: "load-1" })
    );

    expect(response.status).toBe(409);
  });

  it("forwards stop status transitions", async () => {
    apiFetch.mockResolvedValue({ success: true, stop: { _id: "s1", status: "arrived" } });

    const response = await setStopStatus(
      request("http://localhost:3000/api/tms/stops/s1/status", jsonBody({ status: "arrived" })),
      params({ stopId: "s1" })
    );

    expect(response.status).toBe(200);
    const { path, context } = firstBackendCall();
    expect(path).toBe("/api/tms/stops/s1/status");
    expect(JSON.parse(context.init.body).status).toBe("arrived");
  });

  it("maps an illegal stop transition to 409", async () => {
    apiFetch.mockRejectedValue(
      Object.assign(new Error("Cannot move stop."), { status: 409, code: "INVALID_STOP_TRANSITION" })
    );

    const response = await setStopStatus(
      request("http://localhost:3000/api/tms/stops/s1/status", jsonBody({ status: "completed" })),
      params({ stopId: "s1" })
    );

    expect(response.status).toBe(409);
  });

  it("returns the activity timeline for a load", async () => {
    apiFetch.mockResolvedValue({ success: true, count: 0, events: [] });

    const response = await getEvents(new Request("http://localhost:3000/api/tms/loads/load-1/events"), params({ loadId: "load-1" }));

    expect(response.status).toBe(200);
    expect(firstBackendCall().path).toBe("/api/tms/loads/load-1/events");
  });

  it("rejects an activity event without summary or details as 400", async () => {
    apiFetch.mockRejectedValue(
      Object.assign(new Error("summary or details is required."), { status: 400, code: "EVENT_CONTENT_REQUIRED" })
    );

    const response = await createEvent(
      request("http://localhost:3000/api/tms/loads/load-1/events", jsonBody({ type: "note" })),
      params({ loadId: "load-1" })
    );

    expect(response.status).toBe(400);
  });

  it("lists and creates tenders", async () => {
    apiFetch.mockResolvedValueOnce({ success: true, count: 0, tenders: [] });
    apiFetch.mockResolvedValueOnce({ success: true, tender: { _id: "t1", status: "tendered" } });

    const list = await getTenders(new Request("http://localhost:3000/api/tms/loads/load-1/tenders"), params({ loadId: "load-1" }));
    expect(list.status).toBe(200);

    const created = await createTender(
      request("http://localhost:3000/api/tms/loads/load-1/tenders", jsonBody({ carrierId: "c1", rateOffered: 1800 })),
      params({ loadId: "load-1" })
    );
    expect(created.status).toBe(201);

    const { path, context } = lastBackendCall();
    expect(path).toBe("/api/tms/loads/load-1/tenders");
    expect(context.init.method).toBe("POST");
    expect(JSON.parse(context.init.body).carrierId).toBe("c1");
  });

  it("maps tender conflicts to 409", async () => {
    apiFetch.mockRejectedValue(
      Object.assign(new Error("Tender already open."), { status: 409, code: "TENDER_ALREADY_OPEN" })
    );

    const response = await updateTender(
      request("http://localhost:3000/api/tms/tenders/t1", jsonBody({ status: "accepted" }, { method: "PATCH" })),
      params({ tenderId: "t1" })
    );

    expect(response.status).toBe(409);
    const { path, context } = firstBackendCall();
    expect(path).toBe("/api/tms/tenders/t1");
    expect(context.init.method).toBe("PATCH");
  });

  it("returns computed load financials", async () => {
    apiFetch.mockResolvedValue({
      success: true,
      financials: { customerRate: 2500, carrierCost: 1800, accessorials: 100, revenue: 2600, margin: 800, marginPct: 30.77 },
    });

    const response = await getFinancials(new Request("http://localhost:3000/api/tms/loads/load-1/financials"), params({ loadId: "load-1" }));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.financials.margin).toBe(800);
    expect(firstBackendCall().path).toBe("/api/tms/loads/load-1/financials");
  });

  it("saves load financials with PUT", async () => {
    apiFetch.mockResolvedValue({ success: true, financials: { margin: 800 } });

    const response = await putFinancials(
      request("http://localhost:3000/api/tms/loads/load-1/financials", jsonBody({ customerRate: 2500, carrierCost: 1800 })),
      params({ loadId: "load-1" })
    );

    expect(response.status).toBe(200);
    const { context } = firstBackendCall();
    expect(context.init.method).toBe("PUT");
    expect(JSON.parse(context.init.body).customerRate).toBe(2500);
  });

  it("rejects negative financial amounts as 400", async () => {
    apiFetch.mockRejectedValue(
      Object.assign(new Error("carrierCost must be a non-negative number."), { status: 400, code: "INVALID_AMOUNT" })
    );

    const response = await putFinancials(
      request("http://localhost:3000/api/tms/loads/load-1/financials", jsonBody({ carrierCost: -1 })),
      params({ loadId: "load-1" })
    );

    expect(response.status).toBe(400);
  });

  it("returns the company-wide activity history", async () => {
    apiFetch.mockResolvedValue({ success: true, count: 0, events: [] });

    const response = await getActivity(request("http://localhost:3000/api/tms/activity?loadId=load-1"));

    expect(response.status).toBe(200);
    expect(firstBackendCall().path).toBe("/api/tms/activity?loadId=load-1");
    expectVerifiedContext();
  });
});