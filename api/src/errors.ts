// Typed API errors. Bodies never contain request bodies, plaintext or secrets.
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function badRequest(code: string, message: string): ApiError {
  return new ApiError(400, code, message);
}
export function unauthorized(code: string, message: string): ApiError {
  return new ApiError(401, code, message);
}
export function forbidden(code: string, message: string): ApiError {
  return new ApiError(403, code, message);
}
export function unprocessable(code: string, message: string, details?: Record<string, unknown>): ApiError {
  return new ApiError(422, code, message, details);
}
export function unavailable(code: string, message: string): ApiError {
  return new ApiError(503, code, message);
}
export function tooMany(code: string, message: string): ApiError {
  return new ApiError(429, code, message);
}

export function errorBody(err: unknown): { status: number; body: { error: { code: string; message: string; details?: Record<string, unknown> } } } {
  if (err instanceof ApiError) {
    return { status: err.status, body: { error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) } } };
  }
  // Operators need the cause in the logs; the public body stays generic.
  const e = err as { name?: string; message?: string };
  console.error(JSON.stringify({ level: "error", event: "internal-error", name: String(e?.name ?? "unknown").slice(0, 80), message: String(e?.message ?? err).slice(0, 600) }));
  return { status: 500, body: { error: { code: "Internal", message: "internal error" } } };
}
