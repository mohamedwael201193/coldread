// Long-running Node entrypoint for the Coldread API (Render web service).
// Reuses the exact same Vercel function handlers (api/*.ts): each takes a
// web Request and returns a web Response, so this file is only a thin
// node:http -> Request adapter plus routing. No handler logic is duplicated
// here; a fix in a handler fixes both hosts.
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
  { test: (p) => p === "/api/rest" || p.startsWith("/api/rest/"), handler: rest },
];

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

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
    const body = await readBody(req);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === undefined) continue;
      headers.set(k, Array.isArray(v) ? v.join(", ") : v);
    }
    const request = new Request(url.toString(), {
      method: req.method,
      headers,
      body: body.length > 0 ? body : undefined,
      // node:http has no duplex flag on RequestInit in this Node's types;
      // bodies are passed as Buffer, which undici accepts.
    } as RequestInit);
    const response = await route.handler(request);
    const outHeaders: Record<string, string> = {};
    response.headers.forEach((v, k) => {
      outHeaders[k] = v;
    });
    const outBody = Buffer.from(await response.arrayBuffer());
    res.writeHead(response.status, outHeaders);
    res.end(outBody);
  } catch (err) {
    // Never leak internals; the handlers themselves return structured errors.
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { code: "Internal", message: (err as Error).message ?? "internal error" } }));
  }
});

const port = Number(process.env.PORT ?? "3000");
server.listen(port, () => {
  console.log(`coldread-api listening on ${port}`);
});
