// GET /api/fund?address=&jobId= -> PoW challenge token.
// POST /api/fund {address, jobId, challenge, nonce} -> drip DRIP_UQOR.
// Checks in order: zod; challenge HMAC + expiry; PoW bits; job exists and
// stateOf == Open (eth_call); address not already PQ-registered and balance
// below dust; per-IP-hash daily limit (3); global daily cap; then a
// hybrid-signed bank send of DRIP_UQOR from the separate FUNDER account.
import { createPublicClient, http, type Address } from "viem";
import { config, requireFundHmac } from "../src/config.js";
import { ApiError, badRequest, tooMany, unavailable, unprocessable } from "../src/errors.js";
import { funderSigner } from "../src/funder.js";
import { clientIpHashInput, errorResponse, jsonResponse, noStore, readJsonBody, dualHandler } from "../src/http.js";
import { logInfo, logWarn } from "../src/log.js";
import { issueChallengeToken, verifyChallengeToken } from "../src/pow.js";
import { dailyCount, dailySalt, dailySpend, hashIp } from "../src/ratelimit.js";
import { fundBodySchema } from "../src/validation.js";
import { bankBalanceUqor, keyStatus, keyUsable, publicClient } from "../src/chain.js";
import { COLDREAD_ABI } from "../src/abi.js";
import { normalizeToEvm, normalizeToQor1 } from "../src/address.js";

const DUST_UQOR = 500_000n; // 0.5 QOR — an account holding more gets no drip
const PER_IP_DAILY_LIMIT = 3;

async function handler(req: Request): Promise<Response> {
  try {
    if (req.method === "GET") return handleGet(req);
    if (req.method === "POST") return await handlePost(req);
    return jsonResponse(req, 405, { error: { code: "MethodNotAllowed", message: "GET or POST only" } });
  } catch (err) {
    return errorResponse(req, err);
  }
}

function handleGet(req: Request): Response {
  const url = new URL(req.url);
  const address = url.searchParams.get("address") ?? "";
  const jobId = url.searchParams.get("jobId") ?? "";
  if (!/^(0x[0-9a-fA-F]{40}|qor1[0-9a-z]{38,})$/.test(address) || !/^\d+$/.test(jobId)) {
    throw badRequest("InvalidParams", "address and jobId query params required");
  }
  const issued = issueChallengeToken(requireFundHmac(), address, jobId, config.powBits);
  return jsonResponse(req, 200, { challenge: issued.token, bits: issued.bits, expiresAt: issued.expiresAt }, noStore());
}

async function handlePost(req: Request): Promise<Response> {
  const raw = await readJsonBody(req, 8 * 1024);
  const parsed = fundBodySchema.safeParse(raw);
  if (!parsed.success) throw badRequest("InvalidBody", "fund body failed validation");
  const { address, jobId, challenge, nonce } = parsed.data;
  const jobIdStr = String(jobId);

  const pow = verifyChallengeToken(requireFundHmac(), address, jobIdStr, challenge, nonce, config.powBits);
  if (!pow.ok) throw unprocessable("BadPow", pow.reason ?? "proof of work failed");

  if (!config.contractAddress) throw unavailable("ContractNotConfigured", "contract address not configured");
  const client: ReturnType<typeof publicClient> = createPublicClient({ transport: http(config.evmRpc) });
  // Job must exist and be Open (stateOf == 1).
  const state = (await client.readContract({
    address: config.contractAddress,
    abi: COLDREAD_ABI,
    functionName: "stateOf",
    args: [BigInt(jobIdStr)],
  })) as number;
  if (state !== 1) throw unprocessable("JobNotOpen", "job is not open for applications");

  const evm = normalizeToEvm(address);
  const qor1 = normalizeToQor1(address);
  const status = await keyStatus(client, evm as Address);
  if (keyUsable(status) || status.registered) {
    throw unprocessable("AlreadyRegistered", "address already has a PQ key registered");
  }
  const balance = await bankBalanceUqor(qor1);
  if (balance >= DUST_UQOR) throw unprocessable("BalanceTooHigh", "address already holds funds");

  const salt = await dailySalt();
  const ipHash = hashIp(clientIpHashInput(req), salt);
  const perIp = await dailyCount("fund-ip", ipHash, PER_IP_DAILY_LIMIT);
  if (perIp.limited) throw tooMany("IpDailyLimit", "daily drip limit for this network reached");
  const spend = await dailySpend("funder", config.dripUqor);
  if (spend.limited) {
    logWarn("fund-daily-cap", { spent: spend.spent.toString() });
    throw tooMany("FunderDailyCap", "daily funder cap reached");
  }

  const signer = await funderSigner();
  const txHash = await signer.sendUqor(qor1, config.dripUqor);
  logInfo("fund-drip", { jobId: jobIdStr, txHash, amountUqor: config.dripUqor.toString() });
  return jsonResponse(req, 200, { txHash }, noStore());
}

export default dualHandler(handler);
