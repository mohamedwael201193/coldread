// The Coldread job attestation: the exact text a wallet signs, and the checks
// the API runs on it before it verifies the signature.
//
// Why the text is parsed rather than trusted: a signature only proves that
// somebody signed *these bytes*. The bytes have to say what they are good for.
// So the text carries its own version, the site it was signed on, the chain,
// the employer address, the job's two hashes, a nonce and a time — and every
// one of those is checked here, on the server, against the request and the
// chain's own chain id. The page cannot widen any of it.
//
// Field order and one-field-per-line is the format, not a convenience: the
// page builds the same nine lines, and a test on each side pins them.

export const ATTEST_VERSION = "1";
export const ATTEST_TITLE = "Coldread job attestation";

/** A signature is accepted this long before and after its issuedAt. */
export const ATTEST_MAX_AGE_SECONDS = 600;
export const ATTEST_MAX_SKEW_SECONDS = 120;

const HEX32 = /^0x[0-9a-fA-F]{64}$/;
const NONCE = /^[0-9a-f]{16,64}$/;

export interface AttestationFields {
  version: string;
  domain: string;
  chain: string;
  employer: string;
  paramsHash: string;
  metaHash: string;
  nonce: string;
  issuedAt: string;
  issuedAtMs: number;
}

export type AttestationProblem =
  | "AttestationMalformed"
  | "AttestationVersion"
  | "AttestationDomain"
  | "AttestationChain"
  | "AttestationEmployer"
  | "AttestationHash"
  | "AttestationNonce"
  | "AttestationIssuedAt";

/** The ordered field names, exactly as the page writes them. */
export const ATTEST_KEYS = [
  "version",
  "domain",
  "chain",
  "employer",
  "paramsHash",
  "metaHash",
  "nonce",
  "issuedAt",
] as const;

/**
 * Parse and structurally check the text. Everything here is about the text
 * itself; the caller adds the request-bound checks (employer equals the
 * signer, domain in the allowed list, the clock).
 */
export function parseAttestation(text: string): { ok: true; fields: AttestationFields } | { ok: false; problem: AttestationProblem } {
  const lines = text.split("\n");
  if (lines.length !== ATTEST_KEYS.length + 1 || lines[0] !== ATTEST_TITLE) {
    return { ok: false, problem: "AttestationMalformed" };
  }
  const values: Record<string, string> = {};
  for (let i = 0; i < ATTEST_KEYS.length; i++) {
    const key = ATTEST_KEYS[i];
    const line = lines[i + 1];
    const prefix = `${key}: `;
    if (!line.startsWith(prefix)) return { ok: false, problem: "AttestationMalformed" };
    values[key] = line.slice(prefix.length);
  }
  if (values.version !== ATTEST_VERSION) return { ok: false, problem: "AttestationVersion" };
  if (!HEX32.test(values.paramsHash) || !HEX32.test(values.metaHash)) {
    return { ok: false, problem: "AttestationHash" };
  }
  if (!NONCE.test(values.nonce)) return { ok: false, problem: "AttestationNonce" };
  const issuedAtMs = Date.parse(values.issuedAt);
  if (!Number.isFinite(issuedAtMs)) return { ok: false, problem: "AttestationIssuedAt" };
  return {
    ok: true,
    fields: {
      version: values.version,
      domain: values.domain,
      chain: values.chain,
      employer: values.employer,
      paramsHash: values.paramsHash,
      metaHash: values.metaHash,
      nonce: values.nonce,
      issuedAt: values.issuedAt,
      issuedAtMs,
    },
  };
}

/** The clock check: an attestation is a fresh statement, not a standing one. */
export function issuedAtIsFresh(issuedAtMs: number, nowMs: number): boolean {
  return issuedAtMs >= nowMs - ATTEST_MAX_AGE_SECONDS * 1000 && issuedAtMs <= nowMs + ATTEST_MAX_SKEW_SECONDS * 1000;
}
