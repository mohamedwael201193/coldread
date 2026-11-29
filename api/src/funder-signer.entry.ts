// Funder signer entry — bundled by api/scripts/bundle-signer.mjs into
// api/src/vendor/funder-signer.mjs (a single ESM file Vercel can load).
// Sends a hybrid-signed native bank MsgSend from the FUNDER account.
// Uses @qorechain/sdk TxClient (hybrid signing) — verified against
// sdk@0.14.0 types: TxClient.connect({rpcEndpoint, signer}),
// directSignerFromPrivateKey, bankSend(to, coins, {fee:"auto"}),
// ensurePqcRegistered(tx, {pqcKeypair}).
import { TxClient, directSignerFromPrivateKey, ensurePqcRegistered, generatePqcKeypair } from "@qorechain/sdk";
import { hexToBytes } from "viem";

export interface FunderSignerOpts {
  secpKey: `0x${string}`;
  pqcSeed: string; // hex 32-byte seed for the funder's ML-DSA-87 keypair
  restUrl: string;
  cometRpc: string;
  chainId: string;
}

export function createFunderSigner(opts: FunderSignerOpts) {
  let txClient: TxClient | null = null;
  let funderQor1: string | null = null;
  let pqcKeypair: { publicKey: Uint8Array; secretKey: Uint8Array } | null = null;

  async function connect(): Promise<TxClient> {
    if (txClient) return txClient;
    const signer = await directSignerFromPrivateKey(hexToBytes(opts.secpKey), "qor");
    const accounts = await signer.getAccounts();
    funderQor1 = accounts[0]?.address ?? null;
    if (!funderQor1) throw new Error("funder signer has no account");
    pqcKeypair = generatePqcKeypair(hexToBytes(opts.pqcSeed as `0x${string}`));
    txClient = await TxClient.connect({
      rpcEndpoint: opts.cometRpc,
      signer,
      pqcKeypair,
      rest: opts.restUrl,
    });
    return txClient;
  }

  return {
    funderQor1(): string {
      if (!funderQor1) throw new Error("funder not connected yet — call sendUqor first");
      return funderQor1;
    },
    async sendUqor(to: string, amountUqor: bigint): Promise<string> {
      const tx = await connect();
      // First native tx of a new account must be the PoP registration;
      // ensurePqcRegistered is a no-op once registered.
      await ensurePqcRegistered(tx, { pqcKeypair: pqcKeypair!, rest: opts.restUrl });
      const res = await tx.bankSend(to, [{ denom: "uqor", amount: amountUqor.toString() }], { fee: "auto" });
      const hash = (res as { transactionHash?: string }).transactionHash;
      if (!hash) throw new Error("bankSend returned no transactionHash");
      return hash;
    },
  };
}
