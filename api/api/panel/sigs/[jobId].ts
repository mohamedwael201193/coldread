// GET /api/panel/sigs/:jobId — stored signatures grouped by digest.
import { errorResponse, jsonResponse, dualHandler } from "../../../src/http.js";
import { listPanelSigs } from "../../../src/panelSig.js";

async function handler(req: Request): Promise<Response> {
  try {
    if (req.method !== "GET") return jsonResponse(req, 405, { error: { code: "MethodNotAllowed", message: "GET only" } });
    const url = new URL(req.url);
    const parts = url.pathname.split("/").filter(Boolean);
    const jobId = parts[parts.length - 1] ?? "";
    if (!/^\d+$/.test(jobId)) {
      return jsonResponse(req, 400, { error: { code: "InvalidParams", message: "jobId must be numeric" } });
    }
    const sigs = await listPanelSigs(jobId);
    const byDigest: Record<string, typeof sigs> = {};
    for (const s of sigs) {
      (byDigest[s.digest] ??= []).push(s);
    }
    return jsonResponse(req, 200, { jobId, byDigest });
  } catch (err) {
    return errorResponse(req, err);
  }
}

export default dualHandler(handler);
