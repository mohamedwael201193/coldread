import { describe, expect, it } from "vitest";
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
