import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api";

describe("apiFetch trusted tenant headers", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("forwards the active company ID as X-Company-Id", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    await apiFetch("/api/carriers", {
      token: "server-session-token",
      companyId: "a".repeat(24),
    });

    const [, options] = fetchMock.mock.calls[0];
    expect(options.headers.get("Authorization")).toBe("Bearer server-session-token");
    expect(options.headers.get("X-Company-Id")).toBe("a".repeat(24));
    expect(options.headers.get("X-Demo-Mode")).toBeNull();
  });

  it("forwards explicit demo context without a company ID", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    await apiFetch("/api/carriers", { demoMode: true });

    const [, options] = fetchMock.mock.calls[0];
    expect(options.headers.get("X-Demo-Mode")).toBe("true");
    expect(options.headers.get("X-Company-Id")).toBeNull();
  });
});