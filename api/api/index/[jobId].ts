// GET /api/index/:jobId — decoded event cache straight from chain logs.
// Response carries {fromBlock, toBlock, source:"chain"}.
import { config } from "../../src/config.js";
import { errorResponse, jsonResponse, dualHandler } from "../../src/http.js";
import { indexJobEvents } from "../../src/indexer.js";
import { publicClient } from "../../src/chain.js";

async function handler(req: Request): Promise<Response> {
  try {
    if (req.method !== "GET") return jsonResponse(req, 405, { error: { code: "MethodNotAllowed", message: "GET only" } });
    const url = new URL(req.url);
    const parts = url.pathname.split("/").filter(Boolean);
    const jobId = parts[parts.length - 1] ?? "";
    if (!/^\d+$/.test(jobId)) {
      return jsonResponse(req, 400, { error: { code: "InvalidParams", message: "jobId must be numeric" } });
    }
    if (!config.contractAddress) {
      return jsonResponse(req, 503, { error: { code: "ContractNotConfigured", message: "contract address not configured" } });
    }
    const client = publicClient();
    const latest = await client.getBlockNumber();
    const from = config.deployBlock;
    const result = await indexJobEvents(BigInt(jobId), from, latest);
    return jsonResponse(req, 200, result);
  } catch (err) {
    return errorResponse(req, err);
  }
}

export default dualHandler(handler);
