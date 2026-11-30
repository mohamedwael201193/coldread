// /api/health: relayer + funder balances, window liveness, last block,
// contract bytecode-hash match, RPC status, contract address.
// Nothing here contains secrets or request data.
import { keccak256, type Address, type Hex } from "viem";
import { config } from "./config.js";
import { bankBalanceUqor, evmWindow, publicClient } from "./chain.js";

export interface HealthReport {
  ok: boolean;
  chainId: number;
  cosmosChain: string;
  contract: Address | "";
  deployBlock: string;
  rpcOk: boolean;
  lastBlock: string;
  codeHash: string | null;
  codeHashExpected: string | null;
  codeMatch: boolean | null;
  relayer: { address: string | null; balanceUqor: string | null; window: Awaited<ReturnType<typeof evmWindow>> | null };
  funder: { address: string | null; balanceUqor: string | null };
  warnings: string[];
}

/** Below this the relayer cannot pay many more window re-opens or applies. */
export const LOW_BALANCE_UQOR = 2_000_000n;

/** Pure: human-readable balance warnings, empty when both balances are healthy or unknown. */
export function balanceWarnings(relayerBalanceUqor: string | null, funderBalanceUqor: string | null): string[] {
  const out: string[] = [];
  const low = (v: string | null) => {
    if (v === null) return false;
    try {
      return BigInt(v) < LOW_BALANCE_UQOR;
    } catch {
      return false;
    }
  };
  if (low(relayerBalanceUqor)) out.push(`relayer balance below 2 QOR (${relayerBalanceUqor} uqor): window re-opens and applies may start failing`);
  if (low(funderBalanceUqor)) out.push(`funder balance below 2 QOR (${funderBalanceUqor} uqor): new throwaway accounts may not get their drip`);
  return out;
}

export async function buildHealth(relayerQor1: string | null, funderQor1: string | null): Promise<HealthReport> {
  const client = publicClient();
  let lastBlock = "0";
  let rpcOk = false;
  let codeHash: string | null = null;
  try {
    const block = await client.getBlockNumber();
    lastBlock = block.toString();
    rpcOk = true;
    if (config.contractAddress) {
      const code = await client.getBytecode({ address: config.contractAddress });
      codeHash = code ? keccak256(code as Hex) : keccak256("0x");
    }
  } catch {
    rpcOk = false;
  }
  const expected = process.env.COLDREAD_CODE_HASH ?? null;
  const codeMatch = expected && codeHash ? expected.toLowerCase() === codeHash.toLowerCase() : null;

  let relayerBalance: string | null = null;
  let window: Awaited<ReturnType<typeof evmWindow>> | null = null;
  if (relayerQor1) {
    try {
      relayerBalance = (await bankBalanceUqor(relayerQor1)).toString();
    } catch {
      relayerBalance = null;
    }
    try {
      window = await evmWindow(relayerQor1);
    } catch {
      window = null;
    }
  }
  let funderBalance: string | null = null;
  if (funderQor1) {
    try {
      funderBalance = (await bankBalanceUqor(funderQor1)).toString();
    } catch {
      funderBalance = null;
    }
  }
  const windowLive = window?.live === true;
  return {
    ok: rpcOk && (config.contractAddress ? codeMatch !== false : true) && windowLive,
    chainId: config.chainId,
    cosmosChain: config.cosmosChain,
    contract: config.contractAddress,
    deployBlock: config.deployBlock.toString(),
    rpcOk,
    lastBlock,
    codeHash,
    codeHashExpected: expected,
    codeMatch,
    relayer: { address: relayerQor1, balanceUqor: relayerBalance, window },
    funder: { address: funderQor1, balanceUqor: funderBalance },
    warnings: balanceWarnings(relayerBalance, funderBalance),
  };
}
