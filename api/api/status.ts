// GET /api/status -> last watch result. POST /api/status (HMAC) -> store it.
// Used only by watch.yml. Never commits to the repo.
import { requireStatusHmac } from "../src/config.js";
import { badRequest, unauthorized } from "../src/errors.js";
import { errorResponse, jsonResponse, noStore, readJsonBody, dualHandler } from "../src/http.js";
import { getWatchStatus, setWatchStatus, verifyStatusHmac, type WatchStatus } from "../src/status.js";
import { statusBodySchema } from "../src/validation.js";

async function handler(req: Request): Promise<Response> {
  try {
    if (req.method === "GET") {
      const s = await getWatchStatus();
      if (!s) return jsonResponse(req, 404, { error: { code: "NoStatus", message: "no watch status recorded yet" } });
      return jsonResponse(req, 200, s);
    }
    if (req.method === "POST") {
      const text = await req.text();
      const sig = req.headers.get("x-coldread-hmac") ?? "";
      if (!verifyStatusHmac(requireStatusHmac(), text, sig)) {
        throw unauthorized("BadHmac", "status HMAC verification failed");
      }
      let raw: unknown;
      try {
        raw = JSON.parse(text);
      } catch {
        throw badRequest("InvalidJson", "invalid JSON");
      }
      const parsed = statusBodySchema.safeParse(raw);
      if (!parsed.success) throw badRequest("InvalidBody", "status body failed validation");
      const status: WatchStatus = {
        updatedAt: new Date().toISOString(),
        windowLive: parsed.data.windowLive,
        relayerBalanceUqor: parsed.data.relayerBalanceUqor,
        funderBalanceUqor: parsed.data.funderBalanceUqor,
        lastBlock: parsed.data.lastBlock,
        reverify: parsed.data.reverify,
        ...(parsed.data.note ? { note: parsed.data.note } : {}),
      };
      await setWatchStatus(status);
      return jsonResponse(req, 200, { ok: true }, noStore());
    }
    return jsonResponse(req, 405, { error: { code: "MethodNotAllowed", message: "GET or POST only" } });
  } catch (err) {
    return errorResponse(req, err);
  }
}

export default dualHandler(handler);
