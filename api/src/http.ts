// HTTP helpers for Vercel functions: CORS locked to the app origin, no-store
// on writes, no body logging anywhere. Works with the minimal Request/Response
// shape used by Vercel Node functions and by the vitest harness.
import { config } from "./config.js";
import { errorBody, type ApiError } from "./errors.js";

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  const allowed = config.corsOrigin;
  const headers: Record<string, string> = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  };
  if (allowed && origin === allowed) {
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
    const e = new Error("body too large") as ApiError;
    (e as unknown as { status: number; code: string }).status = 413;
    (e as unknown as { code: string }).code = "BodyTooLarge";
    throw e;
  }
  try {
    return JSON.parse(text);
  } catch {
    const e = new Error("invalid JSON") as ApiError;
    (e as unknown as { status: number }).status = 400;
    (e as unknown as { code: string }).code = "InvalidJson";
    throw e;
  }
}

export function clientIpHashInput(req: Request): string {
  // Vercel puts the client IP in x-forwarded-for (first entry). Only the hash
  // (with a daily salt) is ever stored; the raw IP is never logged or kept.
  const fwd = req.headers.get("x-forwarded-for") ?? "";
  return fwd.split(",")[0].trim() || "unknown";
}
