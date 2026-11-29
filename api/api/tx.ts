// POST /api/tx {data: "0x<calldata>"} (<= 48 KB). Allowlist by 4-byte
// selector, target always the Coldread address, per-selector gas cap.
// Flow: zod, size, selector, eth_call simulation as RELAYER (decoded custom
// error -> 422), gas = estimateGas * 1.1 capped, legacy tx with explicit gas
// inside the window, wait for receipt. Window not live -> 503.
import { config } from "../src/config.js";
import { ApiError, badRequest, unavailable } from "../src/errors.js";
import { errorResponse, jsonResponse, noStore, readJsonBody, dualHandler } from "../src/http.js";
import { logInfo } from "../src/log.js";
import { allowedFunction } from "../src/txAllow.js";
import { txBodySchema } from "../src/validation.js";
import { relayTx } from "../src/relayer.js";
import { evmWindow } from "../src/chain.js";
import type { Hex } from "viem";

async function handler(req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") {
      return jsonResponse(req, 405, { error: { code: "MethodNotAllowed", message: "POST only" } });
    }
    const raw = await readJsonBody(req, 48 * 1024 + 1024);
    const parsed = txBodySchema.safeParse(raw);
    if (!parsed.success) throw badRequest("InvalidBody", "tx body failed validation");
    const data = parsed.data.data as Hex;
    const fn = allowedFunction(data);
    if (!fn) throw new ApiError(403, "SelectorNotAllowed", "calldata selector is not allowlisted");
    if (!config.contractAddress) throw unavailable("ContractNotConfigured", "contract address not configured");

    // Window pre-check (best effort: only when the relayer qor1 is known).
    const relayerQor1 = process.env.RELAYER_QOR1;
    if (relayerQor1) {
      try {
        const w = await evmWindow(relayerQor1);
        if (!w.live) throw unavailable("RelayerWindowUnavailable", "relayer EVM window is not live");
        if (!w.allowedTargets.includes(config.contractAddress.toLowerCase()) && !w.allowedTargets.includes(config.contractAddress)) {
          throw unavailable("RelayerWindowUnavailable", "relayer window does not target this contract");
        }
      } catch (err) {
        if (err instanceof ApiError) throw err;
        // A failed window read must not block relaying when the window may be
        // live; the send itself will fail loudly if it is not.
      }
    }

    const result = await relayTx(data);
    logInfo("relay-tx", { fn: result.functionName, txHash: result.txHash, blockNumber: result.blockNumber.toString(), gasUsed: result.gasUsed.toString(), status: result.status });
    return jsonResponse(req, 200, {
      txHash: result.txHash,
      blockNumber: result.blockNumber.toString(),
      gasUsed: result.gasUsed.toString(),
      status: result.status,
    }, noStore());
  } catch (err) {
    return errorResponse(req, err);
  }
}

export default dualHandler(handler);
