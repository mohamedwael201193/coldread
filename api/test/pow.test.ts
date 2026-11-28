import { describe, expect, it } from "vitest";
import { issueChallengeToken, leadingZeroBits, solvePow, verifyChallengeToken } from "../src/pow.js";

describe("leadingZeroBits", () => {
  it("counts correctly", () => {
    expect(leadingZeroBits("0x00ff")).toBe(8);
    expect(leadingZeroBits("0x8000")).toBe(0);
    expect(leadingZeroBits("0x0001")).toBe(15);
    expect(leadingZeroBits("0x0000")).toBe(16);
  });
});

describe("PoW challenge tokens", () => {
  const hmacKey = "test-hmac-key";
  it("issues a token that verifies with a solved nonce", () => {
    const issued = issueChallengeToken(hmacKey, "0x2222222222222222222222222222222222222222", 1, 12);
    const nonce = solvePow(issued.challenge, 12);
    expect(nonce).not.toBeNull();
    const res = verifyChallengeToken(hmacKey, "0x2222222222222222222222222222222222222222", 1, issued.token, nonce!, 12);
    expect(res.ok).toBe(true);
  });
  it("rejects a token used for a different address or job", () => {
    const issued = issueChallengeToken(hmacKey, "0x2222222222222222222222222222222222222222", 1, 12);
    const nonce = solvePow(issued.challenge, 12)!;
    expect(verifyChallengeToken(hmacKey, "0x3333333333333333333333333333333333333333", 1, issued.token, nonce, 12).ok).toBe(false);
    expect(verifyChallengeToken(hmacKey, "0x2222222222222222222222222222222222222222", 2, issued.token, nonce, 12).ok).toBe(false);
  });
  it("rejects an unsolved nonce and a tampered token", () => {
    const issued = issueChallengeToken(hmacKey, "0x2222222222222222222222222222222222222222", 1, 12);
    expect(verifyChallengeToken(hmacKey, "0x2222222222222222222222222222222222222222", 1, issued.token, "0", 12).ok).toBe(false);
    expect(verifyChallengeToken(hmacKey, "0x2222222222222222222222222222222222222222", 1, `${issued.token}00`, "0", 12).ok).toBe(false);
    expect(verifyChallengeToken(hmacKey, "0x2222222222222222222222222222222222222222", 1, "garbage", "0", 12).ok).toBe(false);
  });
  it("rejects an expired challenge", () => {
    const issued = issueChallengeToken(hmacKey, "0x2222222222222222222222222222222222222222", 1, 12, -60);
    const nonce = solvePow(issued.challenge, 12)!;
    expect(verifyChallengeToken(hmacKey, "0x2222222222222222222222222222222222222222", 1, issued.token, nonce, 12).ok).toBe(false);
  });
});
