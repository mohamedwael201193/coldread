// POST /api/qorex/verify — check a QoreX job attestation.
//
// Two layers, both on the server:
//  1. Binding: the signed text must be a version-1 Coldread attestation, for
//     this chain, from an allowed site, for the signer's own address, with
//     two 64-hex job hashes, a fresh nonce and a fresh issuedAt. A signature
//     proves the bytes; these checks prove what the bytes are good for.
//  2. The signature: verifyMessageWithChain fetches the ML-DSA-87 key the
//     account has registered on chain and checks both halves against it. The
//     page never verifies anything itself, and never supplies a key.
//
// Public data only: an address, the text and the signature. Nothing is stored
// except a claimed nonce (TTL 15 minutes). No secret is read, written or
// logged.
import { verifyMessageWithChain } from "@qorechain/qoresign/network";
import { isQoreSignError } from "@qorechain/qoresign";
import { config } from "../../src/config.js";
import { badRequest } from "../../src/errors.js";
import { dualHandler, errorResponse, jsonResponse, noStore, readJsonBody } from "../../src/http.js";
import { qorexVerifyBodySchema } from "../../src/validation.js";
import { ATTEST_MAX_AGE_SECONDS, ATTEST_MAX_SKEW_SECONDS, issuedAtIsFresh, parseAttestation } from "../../src/attest.js";
import { claimNonce } from "../../src/attestNonce.js";

const PROBLEM_STATUS: Record<string, number> = {
  AttestationMalformed: 400,
  AttestationVersion: 422,
  AttestationDomain: 422,
  AttestationChain: 422,
  AttestationEmployer: 422,
  AttestationHash: 422,
  AttestationNonce: 422,
  AttestationIssuedAt: 422,
};

async function handler(req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") {
      return jsonResponse(req, 405, { error: { code: "MethodNotAllowed", message: "POST only" } });
    }
    const raw = await readJsonBody(req, 16 * 1024);
    const parsed = qorexVerifyBodySchema.safeParse(raw);
    if (!parsed.success) throw badRequest("InvalidBody", "qorex verify body failed validation");
    const { signer, message, signature } = parsed.data;

    // 1. The text says what it is for.
    const att = parseAttestation(message);
    if (!att.ok) {
      const status = PROBLEM_STATUS[att.problem] ?? 422;
      return jsonResponse(req, status, { ok: false, error: { code: att.problem, message: "the attestation text failed its checks" } }, noStore());
    }
    const f = att.fields;
    const fail = (code: string, message: string) =>
      jsonResponse(req, 422, { ok: false, error: { code, message } }, noStore());

    if (f.chain !== config.cosmosChain) return fail("AttestationChain", `the attestation names ${f.chain}, this API is ${config.cosmosChain}`);
    if (!config.attestHosts.includes(f.domain)) {
      return fail("AttestationDomain", "the attestation was not signed for this site");
    }
    if (f.employer !== signer) return fail("AttestationEmployer", "the attestation names a different employer than the signer");
    if (!issuedAtIsFresh(f.issuedAtMs, Date.now())) {
      return fail("AttestationIssuedAt", `issuedAt must be within ${ATTEST_MAX_AGE_SECONDS}s before and ${ATTEST_MAX_SKEW_SECONDS}s after now`);
    }

    // 2. One use per nonce inside that window.
    let claim;
    try {
      claim = await claimNonce(f.nonce, ATTEST_MAX_AGE_SECONDS + ATTEST_MAX_SKEW_SECONDS);
    } catch {
      return jsonResponse(req, 503, { ok: false, error: { code: "NonceStoreUnavailable", message: "the replay guard is unavailable, so nothing was accepted" } }, noStore());
    }
    if (claim === "replay") {
      return jsonResponse(req, 409, { ok: false, error: { code: "ReplayedAttestation", message: "this attestation was already used" } }, noStore());
    }

    // 3. The signature, against the key registered on chain.
    let possessionProven = false;
    try {
      const res = await verifyMessageWithChain({
        rest: config.restUrl,
        chainId: config.cosmosChain,
        signer,
        data: message,
        signature,
        requirePq: false,
      });
      possessionProven = res.possessionProven;
    } catch (err) {
      if (isQoreSignError(err)) {
        return jsonResponse(req, 422, { ok: false, error: { code: err.code, message: err.message } }, noStore());
      }
      throw err;
    }

    const pqPresent = signature.pq !== undefined;
    return jsonResponse(
      req,
      200,
      {
        ok: true,
        signer,
        signatureType: signature.signatureType,
        pqPresent,
        possessionProven,
        // The honest label: both halves checked is the strong claim; a
        // classical-only signature is reported as exactly that.
        hybridProven: pqPresent && possessionProven,
        binding: { version: f.version, domain: f.domain, chain: f.chain, employer: f.employer, paramsHash: f.paramsHash, metaHash: f.metaHash, issuedAt: f.issuedAt },
      },
      noStore(),
    );
  } catch (err) {
    return errorResponse(req, err);
  }
}

export default dualHandler(handler);
