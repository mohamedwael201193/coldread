// HTTP helpers for Vercel functions: CORS locked to the app origin, no-store
// on writes, no body logging anywhere. Works with the minimal Request/Response
// shape used by Vercel Node functions and by the vitest harness.
import type { IncomingMessage, ServerResponse } from "node:http";
import { config } from "./config.js";
import { ApiError, errorBody } from "./errors.js";

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  const allowedList = config.corsOrigin.split(",").map((o) => o.trim()).filter(Boolean);
  const allowed = allowedList.includes(origin) ? origin : "";
  const headers: Record<string, string> = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  };
  if (allowed) {
    headers["Access-Control-Allow-Origin"] = allowed;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
    headers["Vary"] = "Origin";
  }
  return headers;
}

export function jsonResponse(req: Request, status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body, (_k, v) => (typeof v === "bigint" ? v.toString() : v)), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(req), ...extra },
  });
}

export function errorResponse(req: Request, err: unknown): Response {
  const { status, body } = errorBody(err);
  return jsonResponse(req, status, body, { "Cache-Control": "no-store" });
}

export function noStore(): Record<string, string> {
  return { "Cache-Control": "no-store" };
}

/** Read a JSON body with a hard size cap. Never logs the body. */
export async function readJsonBody(req: Request, maxBytes: number): Promise<unknown> {
  const text = await req.text();
  if (new TextEncoder().encode(text).length > maxBytes) {
    // Real ApiError (not a plain Error with bolted-on props): errorBody
    // only maps ApiError instances to their status, anything else is 500.
    throw new ApiError(413, "BodyTooLarge", "body too large");
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, "InvalidJson", "invalid JSON");
  }
}

export function clientIpHashInput(req: Request): string {
  // Vercel puts the client IP in x-forwarded-for (first entry). Only the hash
  // (with a daily salt) is ever stored; the raw IP is never logged or kept.
  const fwd = req.headers.get("x-forwarded-for") ?? "";
  return fwd.split(",")[0].trim() || "unknown";
}

// ---------------------------------------------------------------------------
// Node <-> Web adapter.
//
// Root cause of the 2026-11-29 Vercel 500s (FUNCTION_INVOCATION_FAILED on
// every endpoint): Vercel's Node runtime invokes a default-export function
// as a Node listener — listener(req, res) with an http IncomingMessage and
// ServerResponse (@vercel/node serverless-handler.mjs, compileUserCode) —
// NOT with a web Request. Our handlers assumed a web Request, so the first
// jsonResponse/errorResponse threw "req.headers.get is not a function"
// (IncomingMessage.headers is a plain object), and POST handlers would
// equally fail on req.text()/req.json(). The same handlers answer 200 when
// called with a real web Request, which is why local tests passed.
//
// dualHandler() wraps a web handler so it answers both ways: a one-argument
// call keeps the web path (vitest harness, Render server adapter); a
// two-argument (req, res) call — the Vercel launcher shape — converts the
// Node request to a web Request, runs the handler, and writes the web
// Response onto the ServerResponse. The Render server (server.entry.ts)
// reuses nodeRequestToWebRequest/writeWebResponse instead of its own copy.
// ---------------------------------------------------------------------------

/** A web (Request) -> Response handler, the shape every api/*.ts implements. */
export type WebHandler = (req: Request) => Promise<Response>;

function readNodeBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

/** Build a web Request from a Node IncomingMessage (Vercel launcher input). */
export async function nodeRequestToWebRequest(req: IncomingMessage): Promise<Request> {
  const host = req.headers.host ?? "localhost";
  const url = `http://${host}${req.url ?? "/"}`;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (v === undefined) continue;
    headers.set(k, Array.isArray(v) ? v.join(", ") : v);
  }
  const body = await readNodeBody(req);
  const init = { method: req.method ?? "GET", headers } as RequestInit & { body?: Buffer };
  if (body.length > 0) init.body = body; // undici accepts a Buffer body
  return new Request(url, init);
}

/** Write a web Response onto a Node ServerResponse. */
export async function writeWebResponse(res: ServerResponse, response: Response): Promise<void> {
  const headers: Record<string, string | string[]> = {};
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() === "set-cookie") return;
    headers[key] = value;
  });
  const setCookie = response.headers.getSetCookie?.();
  if (setCookie && setCookie.length > 0) headers["set-cookie"] = setCookie;
  const body = Buffer.from(await response.arrayBuffer());
  res.writeHead(response.status, headers);
  res.end(body);
}

/**
 * Wrap a web handler so Vercel's Node runtime can invoke it as
 * listener(req, res) while one-argument web callers keep working.
 * The Node branch always ends the response, even if the handler throws.
 */
export function dualHandler(fn: WebHandler): {
  (req: Request): Promise<Response>;
  (req: IncomingMessage, res: ServerResponse): Promise<void>;
};
// Implementation signature is intentionally loose (any): the two overloads
// above are the public contract (one-arg web call -> Response, two-arg
// Node call -> void). A Promise<Response | void> implementation return is
// not assignable to the Promise<void> overload, so the impl uses any.
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export function dualHandler(fn: WebHandler): any {
  return async (req: Request | IncomingMessage, res?: ServerResponse): Promise<Response | void> => {
    if (res && typeof res.writeHead === "function") {
      try {
        const webReq = await nodeRequestToWebRequest(req as IncomingMessage);
        const webRes = await fn(webReq);
        await writeWebResponse(res, webRes);
      } catch (err) {
        if (!res.writableEnded) {
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: { code: "Internal", message: (err as Error).message ?? "internal error" } }));
        }
      }
      return;
    }
    return fn(req as Request);
  };
}
