import { describe, expect, it } from "vitest";
import { afterEach, vi } from "vitest";
import { deriveRelayer, isDianaTestnet, KEY_FORMAT, needsRenewal, renewalAllowed, safeMessage, startWindowKeeper, MAX_RENEWALS_PER_DAY } from "../src/windowKeeper.js";

const C = "0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133";
const live = { live: true, remainingBlocks: 15000n, remainingTxs: 40n, allowedTargets: [C] };

describe("window keeper decisions", () => {
  it("leaves a healthy scoped window alone", () => expect(needsRenewal(live, C)).toBe(false));
  it("renews when there is no window or it is not live", () => {
    expect(needsRenewal(null, C)).toBe(true);
    expect(needsRenewal({ ...live, live: false }, C)).toBe(true);
  });
  it("renews below the block or tx threshold", () => {
    expect(needsRenewal({ ...live, remainingBlocks: 7999n }, C)).toBe(true);
    expect(needsRenewal({ ...live, remainingTxs: 9n }, C)).toBe(true);
  });
  it("renews when the window is not scoped to exactly the Coldread contract", () => {
    expect(needsRenewal({ ...live, allowedTargets: [] }, C)).toBe(true);
    expect(needsRenewal({ ...live, allowedTargets: [C, "0x0000000000000000000000000000000000000001"] }, C)).toBe(true);
  });
  it("matches the contract case-insensitively", () => expect(needsRenewal({ ...live, allowedTargets: [C.toUpperCase().replace("0X", "0x")] }, C)).toBe(false));
});

describe("window keeper guards", () => {
  const diana = { chainId: 9800, cosmosChain: "qorechain-diana", restUrl: "https://api-testnet.qore.host", cometRpc: "https://rpc-testnet.qore.host", evmRpc: "https://evm-testnet.qore.host" };
  it("accepts Diana testnet", () => expect(isDianaTestnet(diana)).toBe(true));
  it("refuses another chain id, cosmos chain or host", () => {
    expect(isDianaTestnet({ ...diana, chainId: 1 })).toBe(false);
    expect(isDianaTestnet({ ...diana, cosmosChain: "qorechain-main" })).toBe(false);
    expect(isDianaTestnet({ ...diana, restUrl: "https://api.qore.host" })).toBe(false);
    expect(isDianaTestnet({ ...diana, evmRpc: "https://evil.example" })).toBe(false);
  });
  it("caps renewals per rolling day", () => {
    const now = Date.now();
    const full = Array.from({ length: MAX_RENEWALS_PER_DAY }, (_, i) => now - i * 1000);
    expect(renewalAllowed(full, now)).toBe(false);
    expect(renewalAllowed(full.map((t) => t - 25 * 3600 * 1000), now)).toBe(true);
  });
});

describe("window keeper value trigger", () => {
  const w = { live: true, remainingBlocks: 15000n, remainingTxs: 40n, allowedTargets: [C], remainingValue: 1_000_000n };
  it("renews when remaining value is below one apply", () => expect(needsRenewal(w, C, 2_000_000n)).toBe(true));
  it("keeps the window when value covers an apply", () => expect(needsRenewal(w, C, 400_000n)).toBe(false));
});

describe("window keeper never leaks key material", () => {
  const BAD = "0xSUPERSECRETnotHEXvalue1234";
  const logs: string[] = [];
  afterEach(() => { vi.restoreAllMocks(); logs.length = 0; });
  it("format check accepts a real shape and rejects a bad one", () => {
    expect(KEY_FORMAT.test("0x" + "ab".repeat(32))).toBe(true);
    expect(KEY_FORMAT.test(BAD)).toBe(false);
  });
  it("deriveRelayer throws a fixed message without the input", async () => {
    const err = await deriveRelayer(BAD, BAD).catch((e: Error) => e);
    expect(String((err as Error).message)).not.toContain("SUPERSECRET");
    expect(String((err as Error).message)).toContain("details not shown");
  });
  it("safeMessage hides everything before derivation", () => {
    expect(safeMessage(new Error(BAD), false)).not.toContain("SUPERSECRET");
  });
  it("startWindowKeeper with a bad key logs nothing containing it", () => {
    for (const m of ["log", "warn", "error"] as const) vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { logs.push(a.join(" ")); });
    process.env.WINDOW_KEEPER = "1";
    process.env.RELAYER_SECP_KEY = BAD;
    process.env.RELAYER_PQC_SEED = BAD;
    startWindowKeeper();
    expect(logs.join("\n")).toContain("invalid key format");
    delete process.env.WINDOW_KEEPER; delete process.env.RELAYER_SECP_KEY; delete process.env.RELAYER_PQC_SEED;
    expect(logs.join("\n")).not.toContain("SUPERSECRET");
  });
});
