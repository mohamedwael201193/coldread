import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { allowedFunction, GAS_CAPS, MAX_TX_DATA_BYTES, SELECTOR_TO_FUNCTION } from "../src/txAllow.js";
import { toFunctionSelector } from "viem";

describe("tx allowlist", () => {
  it("allows exactly the 9 protocol selectors", () => {
    expect(SELECTOR_TO_FUNCTION.size).toBe(9);
    for (const name of ["createJob", "submitApplication", "withdraw", "commitScores", "revealScores", "commitShortlist", "release", "ackRelease", "markExpired"]) {
      expect([...SELECTOR_TO_FUNCTION.values()]).toContain(name);
    }
  });
  it("accepts a real submitApplication selector and refuses anything else", () => {
    const applySel = toFunctionSelector("submitApplication(uint64,address,bytes,bytes,bytes32,uint64,bytes)");
    expect(allowedFunction(`${applySel}00`.padEnd(10 + 64, "0") as `0x${string}`)).toBe("submitApplication");
    expect(allowedFunction("0xdeadbeef")).toBeNull();
    expect(allowedFunction("0x")).toBeNull();
    expect(allowedFunction("0xa9059cbb" as never)).toBeNull(); // ERC20 transfer
  });
  it("caps calldata at 48 KB", () => {
    expect(MAX_TX_DATA_BYTES).toBe(48 * 1024);
  });
  it("gas caps mirror ops/gas.json", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const gas = JSON.parse(readFileSync(path.join(here, "..", "ops", "gas.json"), "utf8")) as Record<string, number>;
    for (const [name, cap] of Object.entries(GAS_CAPS)) {
      expect(gas[name]).toBe(cap);
    }
    expect(gas.maxTxDataBytes).toBe(MAX_TX_DATA_BYTES);
  });
});
