// Funder: hybrid-signed bank send of DRIP_UQOR from the separate FUNDER
// account. The Cosmos signing path is bundled by api/scripts/bundle-signer.mjs
// into src/vendor/funder-signer.mjs (ESM-only deps break Vercel's Node runtime
// otherwise — plan pitfall 18). This module is the typed seam: it dynamically
// imports the bundle so unit tests can run without it, and validates inputs
// before any send. Blast radius of a leak = the funder float (<= 15 QOR) plus
// the daily cap; the funder is never the relayer.
import type { Address, Hex } from "viem";
import { config, requireFunderKeys } from "./config.js";

export interface FunderSigner {
  /** Send uqor from the funder to `to` (qor1). Returns the Cosmos tx hash. */
  sendUqor(to: string, amountUqor: bigint): Promise<string>;
  funderQor1(): string;
}

let cached: FunderSigner | null = null;

export async function funderSigner(): Promise<FunderSigner> {
  if (cached) return cached;
  const mod = (await import("./vendor/funder-signer.mjs")) as { createFunderSigner: (opts: {
    secpKey: Hex;
    pqcSeed: string;
    restUrl: string;
    cometRpc: string;
    chainId: string;
  }) => FunderSigner };
  const { secpKey, pqcSeed } = requireFunderKeys();
  cached = mod.createFunderSigner({
    secpKey,
    pqcSeed,
    restUrl: config.restUrl,
    cometRpc: config.cometRpc,
    chainId: config.cosmosChain,
  });
  return cached;
}

/** Validate a drip target before sending. Throws ApiError-shaped Error. */
export function assertDripTarget(address: string): asserts address is Address | string {
  if (!/^(0x[0-9a-fA-F]{40}|qor1[0-9a-z]{38,})$/.test(address)) {
    throw new Error("invalid drip address");
  }
}
