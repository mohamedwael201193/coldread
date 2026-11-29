import { describe, expect, it } from "vitest";
import { encodeFunctionResult, parseAbi, toFunctionSelector } from "viem";
import { decodeKeyStatus, encodeKeyStatusCall } from "../src/chain.js";

// Fixtures are built with viem's ABI encoder against the same ABI the
// decoder assumes, so they carry the REAL on-chain layout and cannot drift
// from it the way the previous hand-packed fixture did (it wrote the offset
// at bytes 24..31 and PoP at byte 64 — neither is where the ABI puts them).
// Layout per plan pitfall 10: offset word 0x80; unregistered = 160 bytes;
// registered = 2752 bytes, 2592-byte key at offset 160.
const KS_ABI = parseAbi(["function pqcKeyStatus(address) view returns (bool, uint8, bytes, bool)"]);

function buildRegistered(pop = true): `0x${string}` {
  const key = `0x${"ab".repeat(2592)}` as `0x${string}`;
  return encodeFunctionResult({ abi: KS_ABI, functionName: "pqcKeyStatus", result: [true, 1, key, pop] });
}

function buildUnregistered(): `0x${string}` {
  return encodeFunctionResult({ abi: KS_ABI, functionName: "pqcKeyStatus", result: [false, 0, "0x", false] });
}

describe("encodeKeyStatusCall (selector fix)", () => {
  it("starts with the pqcKeyStatus(address) selector, then the ABI address", () => {
    const addr = "0x1111111111111111111111111111111111111111";
    const data = encodeKeyStatusCall(addr as `0x${string}`);
    expect(data.slice(0, 10)).toBe(toFunctionSelector("pqcKeyStatus(address)"));
    expect(data.slice(0, 10)).toBe("0x850dfe51");
    expect(data.length).toBe(2 + (4 + 32) * 2);
    expect(data.slice(-40)).toBe(addr.slice(2).toLowerCase());
    // The old bug: bare 32-byte address with no selector.
    expect(data).not.toBe(`0x${addr.slice(2).padStart(64, "0")}`);
  });
});

describe("decodeKeyStatus (strict, fail-closed)", () => {
  it("decodes a registered PoP-proven key", () => {
    const s = decodeKeyStatus(buildRegistered());
    expect(s.registered).toBe(true);
    expect(s.algorithmId).toBe(1);
    expect(s.possessionProven).toBe(true);
    expect(s.key?.length).toBe(2 + 2592 * 2);
  });
  it("treats the 160-byte unregistered layout as not registered", () => {
    const raw = buildUnregistered();
    expect(Buffer.from(raw.slice(2), "hex").length).toBe(160);
    const s = decodeKeyStatus(raw);
    expect(s.registered).toBe(false);
    expect(s.possessionProven).toBe(false);
    expect(s.key).toBeNull();
  });
  it("fails closed on a bad offset, bad key length, and truncated data", () => {
    // Corrupt the offset word (bytes 64..95, value must be 0x80).
    const badOffset = Buffer.from(buildRegistered().slice(2), "hex");
    badOffset.writeUInt8(0x40, 95);
    expect(decodeKeyStatus(`0x${badOffset.toString("hex")}` as `0x${string}`).registered).toBe(false);
    // Corrupt the key-length word (bytes 128..159, value must be 2592).
    const badLen = Buffer.from(buildRegistered().slice(2), "hex");
    badLen.writeBigUInt64BE(100n, 152);
    expect(decodeKeyStatus(`0x${badLen.toString("hex")}` as `0x${string}`).registered).toBe(false);
    expect(decodeKeyStatus("0x1234" as `0x${string}`).registered).toBe(false);
    expect(decodeKeyStatus("0x" as `0x${string}`).registered).toBe(false);
  });
  it("treats a PoP-false registered key as not proven", () => {
    const s = decodeKeyStatus(buildRegistered(false));
    expect(s.registered).toBe(true);
    expect(s.possessionProven).toBe(false);
  });
  it("fails closed when the registered flag is false but a key is present", () => {
    const key = `0x${"ab".repeat(2592)}` as `0x${string}`;
    const raw = encodeFunctionResult({ abi: KS_ABI, functionName: "pqcKeyStatus", result: [false, 1, key, true] });
    expect(decodeKeyStatus(raw).registered).toBe(false);
    expect(decodeKeyStatus(raw).key).toBeNull();
  });
});
