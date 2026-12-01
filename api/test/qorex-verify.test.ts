// /api/qorex/verify — the binding checks, the one-use nonce, and the three
// signature outcomes. verifyMessageWithChain is mocked: these tests are about
// what the handler accepts, refuses and reports, not about the chain.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const verifyMock = vi.fn();
vi.mock("@qorechain/qoresign/network", () => ({
  verifyMessageWithChain: (...args: unknown[]) => verifyMock(...args),
}));

import verify from "../api/qorex/verify.js";

const QOR = "qor1" + "a".repeat(40);
const H32 = (c: string) => "0x" + c.repeat(64);

const sig = (withPq = true) => ({
  signatureType: withPq ? "ml-dsa-87-hybrid" : "secp256k1",
  classical: { keyType: "secp256k1", publicKey: "A".repeat(60), signature: "B".repeat(90) },
  ...(withPq ? { pq: { algorithmId: 1, signature: "C".repeat(90) } } : {}),
});

let nonceCounter = 0;
const nextNonce = () => (nonceCounter++).toString(16).padStart(16, "0");

function text(over: Partial<Record<string, string>> = {}): string {
  const f: Record<string, string> = {
    title: "Coldread job attestation",
    version: "1",
    domain: "coldread-app.vercel.app",
    chain: "qorechain-diana",
    employer: QOR,
    paramsHash: H32("1"),
    metaHash: H32("2"),
    nonce: nextNonce(),
    issuedAt: new Date().toISOString(),
    ...over,
  };
  return [
    f.title,
    `version: ${f.version}`,
    `domain: ${f.domain}`,
    `chain: ${f.chain}`,
    `employer: ${f.employer}`,
    `paramsHash: ${f.paramsHash}`,
    `metaHash: ${f.metaHash}`,
    `nonce: ${f.nonce}`,
    `issuedAt: ${f.issuedAt}`,
  ].join("\n");
}

const call = (method: string, body?: unknown) =>
  (verify as unknown as (r: Request) => Promise<Response>)(
    new Request("http://local/api/qorex/verify", {
      method,
      headers: { "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  );

const post = (message: string, over: { signer?: string; withPq?: boolean } = {}) =>
  call("POST", { signer: over.signer ?? QOR, message, signature: sig(over.withPq ?? true) });

beforeEach(() => {
  verifyMock.mockReset();
  verifyMock.mockResolvedValue({ possessionProven: true });
});

describe("gates that run before any chain call", () => {
  it("answers 405 to GET", async () => {
    expect((await call("GET")).status).toBe(405);
  });

  it("rejects a body that is not shaped like a QoreX signature", async () => {
    const res = await call("POST", { signer: "0xabc", message: "hi", signature: sig() });
    expect(res.status).toBe(400);
    expect(verifyMock).not.toHaveBeenCalled();
  });
});

describe("the text has to say what it is for", () => {
  const cases: Array<[string, Partial<Record<string, string>>, number, string]> = [
    ["a wrong title", { title: "Some other attestation" }, 400, "AttestationMalformed"],
    ["another chain", { chain: "qorechain-vladi" }, 422, "AttestationChain"],
    ["a site that is not ours", { domain: "evil.example" }, 422, "AttestationDomain"],
    ["another employer than the signer", { employer: "qor1" + "b".repeat(40) }, 422, "AttestationEmployer"],
    ["a hash that is not 32 bytes", { paramsHash: "0x1234" }, 422, "AttestationHash"],
    ["a nonce that is not hex", { nonce: "zzzzzzzzzzzzzzzz" }, 422, "AttestationNonce"],
    ["a stale time", { issuedAt: new Date(Date.now() - 11 * 60 * 1000).toISOString() }, 422, "AttestationIssuedAt"],
    ["a time far in the future", { issuedAt: new Date(Date.now() + 5 * 60 * 1000).toISOString() }, 422, "AttestationIssuedAt"],
    ["a wrong version", { version: "2" }, 422, "AttestationVersion"],
  ];

  for (const [name, over, status, code] of cases) {
    it(`refuses ${name} with ${code}`, async () => {
      const res = await post(text(over));
      expect(res.status).toBe(status);
      const body = (await res.json()) as { error?: { code?: string } };
      expect(body.error?.code).toBe(code);
      expect(verifyMock).not.toHaveBeenCalled();
    });
  }

  it("refuses a text whose field order was rearranged", async () => {
    const lines = text().split("\n");
    [lines[2], lines[3]] = [lines[3], lines[2]];
    const res = await post(lines.join("\n"));
    expect(res.status).toBe(400);
    expect(verifyMock).not.toHaveBeenCalled();
  });
});

describe("one use per nonce", () => {
  it("accepts the first use and refuses the replay with 409", async () => {
    const t = text();
    const first = await post(t);
    expect(first.status).toBe(200);
    const second = await post(t);
    expect(second.status).toBe(409);
    const body = (await second.json()) as { error?: { code?: string } };
    expect(body.error?.code).toBe("ReplayedAttestation");
    expect(verifyMock).toHaveBeenCalledTimes(1);
  });
});

describe("what it claims after the chain check", () => {
  it("verifies against the signer and the exact text", async () => {
    const t = text();
    const res = await post(t);
    expect(res.status).toBe(200);
    const arg = verifyMock.mock.calls[0][0] as { signer: string; data: string; chainId: string; requirePq: boolean };
    expect(arg.signer).toBe(QOR);
    expect(arg.data).toBe(t);
    expect(arg.chainId).toBe("qorechain-diana");
    expect(arg.requirePq).toBe(false);
  });

  it("says both halves proven only when the post-quantum half is there and proven", async () => {
    const res = await post(text());
    const body = (await res.json()) as { hybridProven: boolean; possessionProven: boolean; pqPresent: boolean };
    expect(body).toMatchObject({ hybridProven: true, possessionProven: true, pqPresent: true });
  });

  it("labels a classical-only signature as classical only", async () => {
    const res = await post(text(), { withPq: false });
    const body = (await res.json()) as { hybridProven: boolean; pqPresent: boolean; signatureType: string };
    expect(body.hybridProven).toBe(false);
    expect(body.pqPresent).toBe(false);
    expect(body.signatureType).toBe("secp256k1");
  });

  it("labels a present post-quantum half that is not proven", async () => {
    verifyMock.mockResolvedValue({ possessionProven: false });
    const res = await post(text());
    const body = (await res.json()) as { hybridProven: boolean; possessionProven: boolean };
    expect(body.hybridProven).toBe(false);
    expect(body.possessionProven).toBe(false);
  });

  it("returns the chain's own code when the account has no key", async () => {
    verifyMock.mockRejectedValue(Object.assign(new Error("no key"), { name: "QoreSignError", code: "KEY_NOT_REGISTERED" }));
    const res = await post(text());
    expect(res.status).toBe(422);
    const body = (await res.json()) as { error?: { code?: string } };
    expect(body.error?.code).toBe("KEY_NOT_REGISTERED");
  });

  it("returns the chain's own code when the key does not match", async () => {
    verifyMock.mockRejectedValue(Object.assign(new Error("mismatch"), { name: "QoreSignError", code: "KEY_MISMATCH" }));
    const res = await post(text());
    expect(res.status).toBe(422);
    const body = (await res.json()) as { error?: { code?: string } };
    expect(body.error?.code).toBe("KEY_MISMATCH");
  });
});
