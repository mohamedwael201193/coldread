// API configuration — env only, no secrets in code. Defaults are Diana testnet.
import type { Address, Hex } from "viem";

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`missing env ${name}`);
  return v;
}
function opt(name: string, fallback: string): string {
  return process.env[name] ?? fallback;
}

export const config = {
  evmRpc: opt("EVM_RPC", "https://evm-testnet.qore.host"),
  restUrl: opt("REST_URL", "https://api-testnet.qore.host"),
  cometRpc: opt("COMET_RPC", "https://rpc-testnet.qore.host"),
  chainId: 9800,
  cosmosChain: "qorechain-diana",
  contractAddress: (process.env.COLDREAD_ADDRESS ?? "") as Address,
  deployBlock: BigInt(opt("COLDREAD_DEPLOY_BLOCK", "0")),
  corsOrigin: opt("CORS_ALLOW_ORIGIN", ""),
  dripUqor: BigInt(opt("DRIP_UQOR", "100000")),
  funderDailyCapUqor: BigInt(opt("FUNDER_DAILY_CAP_UQOR", "6000000")),
  powBits: Number(opt("POW_BITS", "18")),
  fundHmac: opt("FUND_HMAC", ""),
  statusHmac: opt("STATUS_HMAC", ""),
  upstashUrl: opt("UPSTASH_REDIS_REST_URL", ""),
  upstashToken: opt("UPSTASH_REDIS_REST_TOKEN", ""),
  relayerSecpKey: (process.env.RELAYER_SECP_KEY ?? "") as Hex,
  funderSecpKey: (process.env.FUNDER_SECP_KEY ?? "") as Hex,
  funderPqcSeed: process.env.FUNDER_PQC_SEED ?? "",
  explorer: "https://explore.qore.network/tx/",
  // Sites an attestation may be signed for. The page writes its own host into
  // the signed text; this list is what the server accepts. Override with
  // ATTEST_HOSTS (comma separated, no scheme) to add a preview host.
  attestHosts: opt("ATTEST_HOSTS", "coldread-app.vercel.app,coldread-app-sepia.vercel.app")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean),
};

export function requireRelayerKey(): Hex {
  return req("RELAYER_SECP_KEY") as Hex;
}
export function requireFunderKeys(): { secpKey: Hex; pqcSeed: string } {
  return { secpKey: req("FUNDER_SECP_KEY") as Hex, pqcSeed: req("FUNDER_PQC_SEED") };
}
export function requireFundHmac(): string {
  return req("FUND_HMAC");
}
export function requireStatusHmac(): string {
  return req("STATUS_HMAC");
}
export function hasKv(): boolean {
  return Boolean(config.upstashUrl && config.upstashToken);
}
