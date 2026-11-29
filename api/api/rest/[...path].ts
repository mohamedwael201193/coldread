// GET /rest/* — key-less REST proxy, allowlisted prefixes only.
import { errorResponse, jsonResponse, dualHandler } from "../../src/http.js";
import { forwardRest } from "../../src/proxy.js";

async function handler(req: Request): Promise<Response> {
  try {
    if (req.method !== "GET") return jsonResponse(req, 405, { error: { code: "MethodNotAllowed", message: "GET only" } });
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/api\/rest/, "") || "/";
    const full = path + url.search;
    const { status, body } = await forwardRest(full);
    return jsonResponse(req, status, body);
  } catch (err) {
    return errorResponse(req, err);
  }
}

export default dualHandler(handler);
