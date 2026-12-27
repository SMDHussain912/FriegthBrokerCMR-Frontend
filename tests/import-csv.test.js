import { describe, expect, it } from "vitest";
import { parseCsvText } from "@/lib/import-csv";

describe("CSV validation before submitting a batch", () => {
  const header = "legalName,dotNumber,mcNumber,authorityGrantDate\r\n";
  it("preserves quoted names, line breaks and leading zeros", () => {
    const rows = parseCsvText(header + '"North, ""West""\nFreight",001,MC1,2024-02-29', "carriers");
    expect(rows[0].legalName).toEqual('North, "West"\nFreight');
    expect(rows[0].dotNumber).toEqual("001");
  });
  it("reports invalid dates even when the first row is valid", () => {
    expect(() => parseCsvText(header + "First,1,MC1,2024-02-29\nSecond,2,MC2,2025-02-29", "carriers")).toThrow(/data row 2/);
  });
  it("rejects shifted columns and duplicate headers", () => {
    expect(() => parseCsvText("name,email\nSmith, Ltd,example")).toThrow(/column count/);
    expect(() => parseCsvText("name,name\nA,B")).toThrow(/unique/);
  });
});
