// Key-less CORS proxies (plan section 7.2). The browser cannot call
// rpc-testnet / api-testnet directly (no CORS); evm-testnet has CORS.
// Allowlisted methods and REST prefixes only; broadcast_tx_sync is allowed
// so applicants can register PoP through the proxy. No secret is ever proxied.
import { config } from "./config.js";

export const ALLOWED_RPC_METHODS = new Set([
  "eth_chainId",
  "eth_blockNumber",
  "eth_call",
  "eth_getLogs",
  "eth_getBlockByNumber",
  "eth_getTransactionByHash",
  "eth_getTransactionReceipt",
  "eth_estimateGas",
  "eth_gasPrice",
  "net_version",
  "broadcast_tx_sync",
  "broadcast_tx_async",
  "broadcast_tx_commit",
  "tx", // StargateClient.broadcastTx polls the tx by hash until it is included
  "abci_query",
  "health",
  "status",
]);

export const ALLOWED_REST_PREFIXES = [
  "/qorechain/pqc/v1/",
  "/cosmos/bank/v1beta1/balances/",
  "/cosmos/tx/v1beta1/txs/",
  "/cosmos/base/tendermint/v1beta1/",
  "/cosmos/auth/v1beta1/accounts/",
];

export function restAllowed(path: string): boolean {
  const clean = (path.split("?")[0] as string).replace(/\/+$/, "");
  return ALLOWED_REST_PREFIXES.some((p) => {
    const base = p.replace(/\/+$/, "");
    return clean === base || clean.startsWith(`${base}/`);
  });
}

export function rpcMethodAllowed(method: string): boolean {
  return ALLOWED_RPC_METHODS.has(method);
}

/** Forward a JSON-RPC payload to the EVM host (eth_*) or the CometBFT host
 * (broadcast_tx_* and abci_*). Returns the upstream JSON verbatim. */
export async function forwardRpc(payload: unknown): Promise<{ status: number; body: unknown }> {
  const body = payload as { method?: string; jsonrpc?: string; id?: unknown; params?: unknown };
  // cosmjs confirms a broadcast with tx_search on one tx hash. Only that exact query shape is allowed.
  const hashLookup = body?.method === "tx_search"
    && typeof (body.params as { query?: unknown } | undefined)?.query === "string"
    && /^tx\.hash='[0-9A-Fa-f]{64}'$/.test((body.params as { query: string }).query);
  if (!body || typeof body.method !== "string" || !(rpcMethodAllowed(body.method) || hashLookup)) {
    return { status: 403, body: { error: { code: "MethodNotAllowed", message: "rpc method not allowlisted" } } };
  }
  const isComet = body.method.startsWith("broadcast_tx") || body.method.startsWith("abci_") || body.method === "status" || body.method === "health" || body.method === "tx" || hashLookup;
  const url = isComet ? config.cometRpc : config.evmRpc;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  try {
    return { status: res.status, body: JSON.parse(text) };
  } catch {
    return { status: res.status, body: { error: { code: "UpstreamBadJson", message: "upstream returned non-JSON" } } };
  }
}

export async function forwardRest(path: string): Promise<{ status: number; body: unknown }> {
  if (!restAllowed(path)) {
    return { status: 403, body: { error: { code: "PrefixNotAllowed", message: "rest prefix not allowlisted" } } };
  }
  const res = await fetch(`${config.restUrl}${path}`, { headers: { Accept: "application/json" } });
  const text = await res.text();
  try {
    return { status: res.status, body: JSON.parse(text) };
  } catch {
    return { status: res.status, body: { error: { code: "UpstreamBadJson", message: "upstream returned non-JSON" } } };
  }
}
