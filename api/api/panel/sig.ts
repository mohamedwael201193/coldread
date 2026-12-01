// POST /api/panel/sig — store a panel member's ML-DSA-87 signature over a
// shortlist digest. The signature is verified server-side against the member's
// registered key (fetched from REST, hash-checked against the pinned panel key)
// before storage. Public data only; body <= 16 KB; KV TTL 30 days.
import { keccak256, type Address, type Hex } from "viem";
import { config } from "../../src/config.js";
import { badRequest, unprocessable } from "../../src/errors.js";
import { errorResponse, jsonResponse, noStore, readJsonBody, dualHandler } from "../../src/http.js";
import { logInfo } from "../../src/log.js";
import { panelSigBodySchema } from "../../src/validation.js";
import { storePanelSig } from "../../src/panelSig.js";
import { publicClient } from "../../src/chain.js";
import { COLDREAD_ABI } from "../../src/abi.js";
import { pqMessage } from "../../src/digests.js";

// mldsa.verify is resolved after install; the import is type-checked then.
import { mldsa } from "@qorechain/pqc";
import { evmToQor, fetchPqcStatus } from "@qorechain/sdk";

async function handler(req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") {
      return jsonResponse(req, 405, { error: { code: "MethodNotAllowed", message: "POST only" } });
    }
    // A 4,627-byte signature is 9,256 hex characters on its own, so the cap is 16 KB.
    const raw = await readJsonBody(req, 16 * 1024);
    const parsed = panelSigBodySchema.safeParse(raw);
    if (!parsed.success) throw badRequest("InvalidBody", "panel sig body failed validation");
    const { jobId, memberIdx, digest, sigDeadline, signature } = parsed.data;
    const jobIdStr = String(jobId);

    if (!config.contractAddress) throw unprocessable("ContractNotConfigured", "contract address not configured");
    const client = publicClient();
    const [panel, pkHashes] = (await client.readContract({
      address: config.contractAddress,
      abi: COLDREAD_ABI,
      functionName: "panelOf",
      args: [BigInt(jobIdStr)],
    })) as [Address[], Hex[], Hex[]];
    if (memberIdx >= panel.length) throw unprocessable("NotPanelMember", "memberIdx out of range");
    const member = panel[memberIdx] as Address;
    const pinned = pkHashes[memberIdx] as Hex;

    // Fetch the member's registered ML-DSA key and check the pin.
    // fetchPqcStatus returns {registered, algorithmId, pubkey (hex|bytes),
    // possessionProven}; the address must be qor1.
    const qorMember = evmToQor(member);
    const pqcStatus = await fetchPqcStatus({ rest: config.restUrl, address: qorMember });
    if (!pqcStatus.registered || !pqcStatus.pubkey) {
      throw unprocessable("KeyNotRegistered", "member has no registered PQ key");
    }
    // The SDK hands the key back as bytes, hex, or the REST base64 string.
    const pk = pqcStatus.pubkey as unknown;
    const keyBytes = typeof pk === "string"
      ? (/^(0x)?[0-9a-fA-F]{5184}$/.test(pk) ? Buffer.from(pk.replace(/^0x/, ""), "hex") : Buffer.from(pk, "base64"))
      : Buffer.from(pk as Uint8Array);
    if (keyBytes.length !== 2592) throw unprocessable("KeyBadLength", "registered key is not 2592 bytes");
    const keyHash = keccak256(`0x${keyBytes.toString("hex")}` as Hex);
    if (keyHash.toLowerCase() !== pinned.toLowerCase()) {
      throw unprocessable("KeyPinMismatch", "registered key does not match the pinned panel key");
    }

    const ok = await mldsa.verify(keyBytes, pqMessage(digest as Hex), Buffer.from(signature.slice(2), "hex"));
    if (!ok) throw unprocessable("BadSignature", "signature does not verify against the member key");

    await storePanelSig({
      jobId: jobIdStr,
      memberIdx,
      digest: digest as Hex,
      sigDeadline: String(sigDeadline),
      signature: signature as Hex,
      storedAt: Date.now(),
    });
    logInfo("panel-sig-stored", { jobId: jobIdStr, memberIdx });
    return jsonResponse(req, 200, { ok: true }, noStore());
  } catch (err) {
    return errorResponse(req, err);
  }
}

export default dualHandler(handler);
