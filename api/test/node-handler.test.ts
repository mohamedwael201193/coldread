// Regression test for the 2026-11-29 Vercel 500s: every endpoint returned
// FUNCTION_INVOCATION_FAILED because Vercel's Node runtime invokes a
// default-export function as a Node listener — listener(req, res) with an
// http IncomingMessage/ServerResponse — not with a web Request. The first
// jsonResponse/errorResponse then threw "req.headers.get is not a function".
// These tests invoke the handlers exactly the way the Vercel launcher does
// (createServer(handler)), plus the one-argument web path the vitest
// harness and the Render adapter use. All cases are offline: no chain,
// no KV, no secrets.
import { createServer, type Server } from "node:http";
import { describe, expect, it } from "vitest";
import health from "../api/health.js";
import status from "../api/status.js";
import tx from "../api/tx.js";
import fund from "../api/fund.js";

type NodeListener = (req: unknown, res: unknown) => unknown;

async function withNodeServer(handler: unknown): Promise<{ url: string; close: () => Promise<void> }> {
  const server: Server = createServer(handler as NodeListener);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no server address");
  return {
    url: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

describe("Vercel Node-listener invocation (dualHandler)", () => {
  it("status GET through a Node listener returns 404 NoStatus (not a 500)", async () => {
    const { url, close } = await withNodeServer(status);
    try {
      const res = await fetch(`${url}/api/status`);
      expect(res.status).toBe(404);
      const body = (await res.json()) as { error?: { code?: string } };
      expect(body.error?.code).toBe("NoStatus");
    } finally {
      await close();
    }
  });

  it("tx POST with invalid JSON through a Node listener returns 400 (req.text works)", async () => {
    const { url, close } = await withNodeServer(tx);
    try {
      const res = await fetch(`${url}/api/tx`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not json",
      });
      expect(res.status).toBe(400);
      const body = (await res.json()) as { error?: { code?: string } };
      expect(body.error?.code).toBe("InvalidJson");
    } finally {
      await close();
    }
  });

  it("fund GET with bad params through a Node listener returns 400 (URL parsing works)", async () => {
    const { url, close } = await withNodeServer(fund);
    try {
      const res = await fetch(`${url}/api/fund?address=nope&jobId=1`);
      expect(res.status).toBe(400);
      const body = (await res.json()) as { error?: { code?: string } };
      expect(body.error?.code).toBe("InvalidParams");
    } finally {
      await close();
    }
  });

  it("one-argument web calls still return a Response (harness + Render path)", async () => {
    const res = await status(new Request("https://coldread-api.vercel.app/api/status"));
    expect(res).toBeInstanceOf(Response);
    expect(res.status).toBe(404);
    // Health answers 200 over the web path too (200 holds even if the
    // chain RPC is unreachable — buildHealth degrades to rpcOk:false).
    const h = await health(new Request("https://coldread-api.vercel.app/api/health"));
    expect(h.status).toBe(200);
    const report = (await h.json()) as { chainId?: number };
    expect(report.chainId).toBe(9800);
  });
});
