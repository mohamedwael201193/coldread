import { describe, expect, it } from "vitest";
import { decodeKeyStatus } from "../src/chain.js";

// Layout per plan pitfall 10: offset word 0x80; unregistered = 160 bytes;
// registered = 2752 bytes, 2592-byte key at offset 160.
function buildRegistered(): `0x${string}` {
  const buf = Buffer.alloc(2752, 0);
  buf.writeBigUInt64BE(0x80n, 24);
  buf.writeUInt8(1, 32); // registered
  buf.writeBigUInt64BE(1n, 56); // algo 1
  buf.writeUInt8(1, 64); // possessionProven
  buf.writeBigUInt64BE(2592n, 96);
  buf.fill(0xab, 160, 160 + 2592);
  return `0x${buf.toString("hex")}` as `0x${string}`;
}

describe("decodeKeyStatus (strict, fail-closed)", () => {
  it("decodes a registered PoP-proven key", () => {
    const s = decodeKeyStatus(buildRegistered());
    expect(s.registered).toBe(true);
    expect(s.algorithmId).toBe(1);
    expect(s.possessionProven).toBe(true);
    expect(s.key?.length).toBe(2 + 2592 * 2);
  });
  it("treats the 160-byte unregistered layout as not registered", () => {
    const s = decodeKeyStatus(`0x${"00".repeat(160)}` as `0x${string}`);
    expect(s.registered).toBe(false);
    expect(s.possessionProven).toBe(false);
    expect(s.key).toBeNull();
  });
  it("fails closed on a bad offset, bad key length, and truncated data", () => {
    const badOffset = Buffer.alloc(2752, 0);
    badOffset.writeBigUInt64BE(0x40n, 24);
    expect(decodeKeyStatus(`0x${badOffset.toString("hex")}` as `0x${string}`).registered).toBe(false);
    const badLen = Buffer.alloc(2752, 0);
    badLen.writeBigUInt64BE(0x80n, 24);
    badLen.writeBigUInt64BE(100n, 96);
    expect(decodeKeyStatus(`0x${badLen.toString("hex")}` as `0x${string}`).registered).toBe(false);
    expect(decodeKeyStatus("0x1234" as `0x${string}`).registered).toBe(false);
    expect(decodeKeyStatus("0x" as `0x${string}`).registered).toBe(false);
  });
  it("treats a PoP-false registered key as not proven", () => {
    const buf = Buffer.from(buildRegistered().slice(2), "hex");
    buf.writeUInt8(0, 64);
    const s = decodeKeyStatus(`0x${buf.toString("hex")}` as `0x${string}`);
    expect(s.registered).toBe(true);
    expect(s.possessionProven).toBe(false);
  });
});
