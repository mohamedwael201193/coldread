// GET /api/health — window live, balances, contract address match.
import { buildHealth } from "../src/health.js";
import { errorResponse, jsonResponse, dualHandler } from "../src/http.js";

async function handler(req: Request): Promise<Response> {
  if (req.method !== "GET") return jsonResponse(req, 405, { error: { code: "MethodNotAllowed", message: "GET only" } });
  try {
    const report = await buildHealth(
      process.env.RELAYER_QOR1 ?? null,
      process.env.FUNDER_QOR1 ?? null,
    );
    return jsonResponse(req, 200, report);
  } catch (err) {
    return errorResponse(req, err);
  }
}

export default dualHandler(handler);
