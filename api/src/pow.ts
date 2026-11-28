// Proof-of-work for /api/fund (plan section 7.2, POW_BITS default 18).
// Challenge: HMAC-SHA256(FUND_HMAC, address|jobId|expiresAt|randomHex).
// Solution: sha256(challenge | nonce) has POW_BITS leading zero bits.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export interface PowChallenge {
  challenge: string;
  bits: number;
  expiresAt: number; // unix seconds
}

export function leadingZeroBits(hex: string): number {
  const bytes = Buffer.from(hex.replace(/^0x/, ""), "hex");
  let bits = 0;
  for (const b of bytes) {
    if (b === 0) {
      bits += 8;
      continue;
    }
    for (let i = 7; i >= 0; i--) {
      if ((b >> i) & 1) return bits;
      bits++;
    }
    return bits;
  }
  return bits;
}

export function makeChallenge(hmacSecret: string, address: string, jobId: string | number, bits: number, ttlSeconds = 120): PowChallenge {
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
  const random = randomBytes(16).toString("hex");
  const payload = `${address.toLowerCase()}|${jobId}|${expiresAt}|${random}`;
  const challenge = createHmac("sha256", hmacSecret).update(payload).digest("hex");
  return { challenge, bits, expiresAt };
}

export function verifyChallenge(
  hmacSecret: string,
  address: string,
  jobId: string | number,
  challenge: string,
  expiresAt: number,
  nonce: string,
  bits: number,
): { ok: boolean; reason?: string } {
  const now = Math.floor(Date.now() / 1000);
  if (expiresAt <= now) return { ok: false, reason: "challenge expired" };
  if (expiresAt - now > 600) return { ok: false, reason: "challenge expiry too far" };
  if (!/^[0-9a-f]{64}$/.test(challenge)) return { ok: false, reason: "bad challenge format" };
  // The challenge is an HMAC over (address, jobId, expiresAt, random) — the
  // random part is not recoverable server-side, so the server cannot recompute
  // it. Instead the challenge is only accepted as a bearer token whose expiry
  // is enforced by a second HMAC: the client returns the challenge as issued.
  // Binding check: challenge must have been issued for this address/jobId.
  // We enforce this by requiring the caller to present the full issued token
  // `challenge` together with its expiry; the HMAC that binds them is checked
  // in verifyChallengeToken below. This function checks PoW + expiry only.
  void hmacSecret;
  void address;
  void jobId;
  const hash = createHash("sha256").update(`${challenge}|${nonce}`).digest("hex");
  if (leadingZeroBits(hash) < bits) return { ok: false, reason: "insufficient proof of work" };
  return { ok: true };
}

/** Issued token format: `<challengeHex>.<expiresAt>.<bindingHmacHex>` where
 * bindingHmac = HMAC(FUND_HMAC, address|jobId|expiresAt|challengeHex).
 * The client sends the whole token as `challenge`; the server splits it. */
export function issueChallengeToken(
  hmacSecret: string,
  address: string,
  jobId: string | number,
  bits: number,
  ttlSeconds = 120,
): PowChallenge & { token: string } {
  const c = makeChallenge(hmacSecret, address, jobId, bits, ttlSeconds);
  const binding = createHmac("sha256", hmacSecret)
    .update(`${address.toLowerCase()}|${jobId}|${c.expiresAt}|${c.challenge}`)
    .digest("hex");
  return { ...c, token: `${c.challenge}.${c.expiresAt}.${binding}` };
}

export function verifyChallengeToken(
  hmacSecret: string,
  address: string,
  jobId: string | number,
  token: string,
  nonce: string,
  bits: number,
): { ok: boolean; reason?: string } {
  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, reason: "bad challenge token" };
  const [challenge, expiresAtStr, binding] = parts as [string, string, string];
  const expiresAt = Number(expiresAtStr);
  if (!Number.isInteger(expiresAt)) return { ok: false, reason: "bad challenge expiry" };
  const expected = createHmac("sha256", hmacSecret)
    .update(`${address.toLowerCase()}|${jobId}|${expiresAt}|${challenge}`)
    .digest("hex");
  const a = Buffer.from(binding, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, reason: "challenge not issued for this address/job" };
  }
  return verifyChallenge(hmacSecret, address, jobId, challenge, expiresAt, nonce, bits);
}

/** Find a nonce solving the PoW (used by tests and by tools/relay clients). */
export function solvePow(challenge: string, bits: number, maxTries = 5_000_000): string | null {
  for (let n = 0; n < maxTries; n++) {
    const hash = createHash("sha256").update(`${challenge}|${n}`).digest("hex");
    if (leadingZeroBits(hash) >= bits) return String(n);
  }
  return null;
}
