// Long-running Node entrypoint for the Coldread API (Render web service).
// Reuses the exact same Vercel function handlers (api/*.ts): each takes a
// web Request and returns a web Response, so this file is only routing plus
// the shared node:http -> Request adapter in src/http.ts (the same adapter
// the Vercel launcher path uses via dualHandler). No handler logic is
// duplicated here; a fix in a handler fixes both hosts.
// Bundled by api/scripts/bundle-server.mjs into dist/server.mjs.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import health from "./api/health.js";
import fund from "./api/fund.js";
import tx from "./api/tx.js";
import rpc from "./api/rpc.js";
import status from "./api/status.js";
import indexJob from "./api/index/[jobId].js";
import panelSig from "./api/panel/sig.js";
import panelSigs from "./api/panel/sigs/[jobId].js";
import rest from "./api/rest/[...path].js";
import qorexVerify from "./api/qorex/verify.js";
import { startWindowKeeper } from "./src/windowKeeper.js";
import { corsHeaders, nodeRequestToWebRequest, writeWebResponse } from "./src/http.js";

type Handler = (req: Request) => Promise<Response>;

const routes: Array<{ test: (path: string) => boolean; handler: Handler }> = [
  { test: (p) => p === "/api/health", handler: health },
  { test: (p) => p === "/api/fund", handler: fund },
  { test: (p) => p === "/api/tx", handler: tx },
  { test: (p) => p === "/api/rpc", handler: rpc },
  { test: (p) => p === "/api/status", handler: status },
  { test: (p) => p === "/api/panel/sig", handler: panelSig },
  { test: (p) => /^\/api\/index\/[^/]+$/.test(p), handler: indexJob },
  { test: (p) => /^\/api\/panel\/sigs\/[^/]+$/.test(p), handler: panelSigs },
  { test: (p) => p === "/api/qorex/verify", handler: qorexVerify },
  { test: (p) => p === "/api/rest" || p.startsWith("/api/rest/"), handler: rest },
];

const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
  try {
    const url = new URL(req.url ?? "/", "http://coldread.local");
    if (url.pathname === "/" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, service: "coldread-api" }));
      return;
    }
    const route = routes.find((r) => r.test(url.pathname));
    if (!route) {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: { code: "NotFound", message: "no such route" } }));
      return;
    }
    // One-argument call: the web path of dualHandler (handlers stay web
    // shaped); the Node<->Web conversion lives in src/http.ts.
    const request = await nodeRequestToWebRequest(req);
    // CORS preflight: answer it here so browser POSTs (/api/fund, /api/tx) can start.
    if (req.method === "OPTIONS") {
      await writeWebResponse(res, new Response(null, { status: 204, headers: { ...corsHeaders(request), "Access-Control-Max-Age": "600" } }));
      return;
    }
    const response = await route.handler(request);
    await writeWebResponse(res, response);
  } catch (err) {
    // Never leak internals; the handlers themselves return structured errors.
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { code: "Internal", message: (err as Error).message ?? "internal error" } }));
  }
});

const port = Number(process.env.PORT ?? "3000");
server.listen(port, () => {
  console.log(`coldread-api listening on ${port}`);
  startWindowKeeper();
});
