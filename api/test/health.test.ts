import { describe, expect, it } from "vitest";
import { balanceWarnings, LOW_BALANCE_UQOR } from "../src/health.js";

describe("balance warnings", () => {
  it("says nothing when both balances are above the threshold", () => {
    expect(balanceWarnings("7231410", "8641375")).toEqual([]);
  });
  it("warns for a relayer below 2 QOR and names the number", () => {
    const w = balanceWarnings("1999999", "8641375");
    expect(w).toHaveLength(1);
    expect(w[0]).toContain("relayer balance below 2 QOR");
    expect(w[0]).toContain("1999999");
  });
  it("warns for the funder too, and stays quiet on unknown balances", () => {
    expect(balanceWarnings(null, "0")[0]).toContain("funder balance below 2 QOR");
    expect(balanceWarnings(null, null)).toEqual([]);
    expect(balanceWarnings(String(LOW_BALANCE_UQOR), String(LOW_BALANCE_UQOR))).toEqual([]);
  });
});
