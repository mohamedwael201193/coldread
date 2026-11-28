// POST /rpc — key-less JSON-RPC proxy, allowlisted methods only.
import { errorResponse, jsonResponse } from "../src/http.js";
import { forwardRpc } from "../src/proxy.js";

export default async function handler(req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return jsonResponse(req, 405, { error: { code: "MethodNotAllowed", message: "POST only" } });
    const payload = await req.json().catch(() => null);
    if (!payload) return jsonResponse(req, 400, { error: { code: "InvalidJson", message: "invalid JSON" } });
    const { status, body } = await forwardRpc(payload);
    return jsonResponse(req, status, body);
  } catch (err) {
    return errorResponse(req, err);
  }
}
