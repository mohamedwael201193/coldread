import { describe, expect, it, vi } from "vitest";
import { forwardRest, forwardRpc, restAllowed, rpcMethodAllowed } from "../src/proxy.js";

describe("proxy allowlist", () => {
  it("allows only the listed RPC methods", () => {
    expect(rpcMethodAllowed("eth_call")).toBe(true);
    expect(rpcMethodAllowed("broadcast_tx_sync")).toBe(true);
    expect(rpcMethodAllowed("eth_sendTransaction")).toBe(false);
    expect(rpcMethodAllowed("eth_sendRawTransaction")).toBe(false);
    expect(rpcMethodAllowed("personal_unlockAccount")).toBe(false);
  });
  it("allows only the listed REST prefixes", () => {
    expect(restAllowed("/qorechain/pqc/v1/kem/qor1abc")).toBe(true);
    expect(restAllowed("/cosmos/bank/v1beta1/balances/qor1abc")).toBe(true);
    expect(restAllowed("/cosmos/tx/v1beta1/txs?x=1")).toBe(true);
    expect(restAllowed("/cosmos/auth/v1beta1/accounts/qor1abc")).toBe(true);
    expect(restAllowed("/cosmos/bank/v1beta1/supply")).toBe(false);
    expect(restAllowed("/qorechain/pqc/v1/evm_window/qor1abc")).toBe(true);
    expect(restAllowed("/admin/keys")).toBe(false);
  });
  it("refuses a non-allowlisted RPC method without touching the network", async () => {
    const res = await forwardRpc({ jsonrpc: "2.0", id: 1, method: "eth_sendTransaction", params: [] });
    expect(res.status).toBe(403);
  });
  it("refuses a non-allowlisted REST prefix without touching the network", async () => {
    const res = await forwardRest("/admin/keys");
    expect(res.status).toBe(403);
  });
});

describe("proxy tx lookup", () => {
  it("allows the Comet tx method, routes it to the Comet host and keeps tx_search refused", async () => {
    expect(rpcMethodAllowed("tx")).toBe(true);
    expect(rpcMethodAllowed("tx_search")).toBe(false);
    const urls: string[] = [];
    const real = globalThis.fetch;
    globalThis.fetch = vi.fn(async (u: unknown) => { urls.push(String(u)); return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: {} }), { status: 200 }); }) as unknown as typeof fetch;
    try {
      await forwardRpc({ jsonrpc: "2.0", id: 1, method: "tx", params: { hash: "AA" } });
      const refused = await forwardRpc({ jsonrpc: "2.0", id: 2, method: "tx_search", params: {} });
      expect(refused.status).toBe(403);
    } finally { globalThis.fetch = real; }
    expect(urls.length).toBe(1);
    expect(urls[0]).toContain("rpc-testnet.qore.host");
  });
});
