// Types for the esbuild-bundled funder signer (api/src/vendor/funder-signer.mjs).
// The bundle is produced by `node scripts/bundle-signer.mjs` from
// src/funder-signer.entry.ts; this declaration keeps `tsc --noEmit` green
// whether or not the bundle has been built yet.
export interface FunderSigner {
  sendUqor(to: string, amountUqor: bigint): Promise<string>;
  funderQor1(): string;
}

export function createFunderSigner(opts: {
  secpKey: `0x${string}`;
  pqcSeed: string;
  restUrl: string;
  cometRpc: string;
  chainId: string;
}): FunderSigner;
