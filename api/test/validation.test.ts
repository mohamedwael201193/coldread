import { describe, expect, it } from "vitest";
import { fundBodySchema, panelSigBodySchema, statusBodySchema, txBodySchema } from "../src/validation.js";

describe("validation", () => {
  it("rejects a fund body with a bad address or missing PoW", () => {
    expect(fundBodySchema.safeParse({ address: "nope", jobId: 1, challenge: "x".repeat(32), nonce: "1" }).success).toBe(false);
    expect(fundBodySchema.safeParse({ address: "0x2222222222222222222222222222222222222222", jobId: 1, challenge: "x".repeat(32), nonce: "1" }).success).toBe(true);
  });
  it("rejects tx calldata over 48 KB", () => {
    expect(txBodySchema.safeParse({ data: `0x${"00".repeat(48 * 1024 + 1)}` }).success).toBe(false);
    expect(txBodySchema.safeParse({ data: "0x1234" }).success).toBe(true);
  });
  it("requires panel signatures to be exactly 4627 bytes", () => {
    const good = {
      jobId: 1,
      memberIdx: 0,
      digest: `0x${"00".repeat(32)}`,
      sigDeadline: 1000,
      signature: `0x${"ab".repeat(4627)}`,
    };
    expect(panelSigBodySchema.safeParse(good).success).toBe(true);
    expect(panelSigBodySchema.safeParse({ ...good, signature: `0x${"ab".repeat(4626)}` }).success).toBe(false);
    expect(panelSigBodySchema.safeParse({ ...good, memberIdx: 5 }).success).toBe(false);
  });
  it("validates the watch status body", () => {
    expect(statusBodySchema.safeParse({
      windowLive: true, relayerBalanceUqor: "100", funderBalanceUqor: "200", lastBlock: "5",
      reverify: { passed: 12, failed: 0 },
    }).success).toBe(true);
    expect(statusBodySchema.safeParse({ windowLive: true }).success).toBe(false);
  });
});
