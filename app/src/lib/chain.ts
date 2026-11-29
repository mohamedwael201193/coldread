// Chain reads (viem) — EVM RPC direct (it sends CORS headers) and the
// pqcKeyStatus precompile (0x...0a02). All reads are views; nothing here
// signs or sends. Retries mirror the Pocket Drop netfail pattern: a
// rate-limited or dropped response looks like a CORS error in Safari, so
// retry (4 times, 400 ms) before surfacing an error.
import {
  createPublicClient,
  decodeFunctionResult,
  encodeFunctionData,
  http,
  parseAbi,
  type Address,
  type Hex,
} from 'viem';
import { CHAIN_ID, COLDREAD_ADDRESS, EVM_RPC, deployed, dianaChain } from './config';
import { COLDREAD_ABI } from './contract';

// Live-contract flags live in config (no chain import needed to read
// them); re-exported here so existing chain importers keep working.
export { contractAddress, deployed } from './config';

export const pub = createPublicClient({ chain: dianaChain, transport: http(EVM_RPC) });

const KS_ABI = parseAbi(['function pqcKeyStatus(address) view returns (bool, uint8, bytes, bool)']);
const KEYS_PRECOMPILE = '0x0000000000000000000000000000000000000a02' as Address;

export interface KeyStatus {
  registered: boolean;
  algoId: number;
  keyBytes: number;
  possessionProven: boolean;
}

/** Strict pqcKeyStatus read (plan §3 pitfall 10: unregistered = 160 bytes, registered = 2,752 bytes with a 2,592-byte key). */
export async function keyStatus(evm: Address): Promise<KeyStatus> {
  const data = encodeFunctionData({ abi: KS_ABI, functionName: 'pqcKeyStatus', args: [evm] });
  const r = await pub.call({ to: KEYS_PRECOMPILE, data });
  const [registered, algoId, key, possessionProven] = decodeFunctionResult({
    abi: KS_ABI,
    functionName: 'pqcKeyStatus',
    data: r.data ?? '0x',
  });
  return { registered, algoId, keyBytes: ((key as Hex).length - 2) / 2, possessionProven };
}

export const keyUsable = (s: KeyStatus) => s.registered && s.algoId === 1 && s.keyBytes === 2592 && s.possessionProven;

/** Retry a read up to 4 times with 400 ms back-off (rate-limit / Safari CORS-lookalike). */
export async function withRetry<T>(fn: () => Promise<T>, tries = 4, delayMs = 400): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      if (i < tries - 1) await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw last;
}

export async function latestBlock(): Promise<bigint> {
  return withRetry(() => pub.getBlockNumber());
}

/** Read a job + panel + score status. Throws when the contract is not deployed yet. */
export type JobView = readonly [
  Address, Hex, Hex,
  number, number, number, number, number,
  bigint, bigint, bigint, bigint,
  Hex, Address,
  bigint, number, number, number, number, number,
  boolean, bigint, bigint, bigint, Hex, boolean,
];
export type AppView = readonly [
  Address, bigint, Hex, Hex, Hex, bigint, bigint, number, Hex, bigint, bigint,
];

async function read<T>(functionName: string, args: unknown[]): Promise<T> {
  const address = COLDREAD_ADDRESS as Address;
  return pub.readContract({ address, abi: COLDREAD_ABI, functionName, args }) as Promise<T>;
}

export async function readJob(jobId: bigint) {
  if (!deployed) throw new Error('Contract not deployed yet.');
  const [job, panel, scores] = await Promise.all([
    read<JobView>('getJob', [jobId]),
    read<readonly [readonly Address[], readonly Hex[], readonly Hex[]]>('panelOf', [jobId]),
    read<readonly [readonly Hex[], readonly Hex[]]>('scoreStatus', [jobId]),
  ]);
  const state = await read<number>('stateOf', [jobId]);
  return { job, panel, scores, state };
}

export async function readApp(appId: Hex) {
  if (!deployed) throw new Error('Contract not deployed yet.');
  const app = await read<AppView>('getApp', [appId]);
  const [neverRevealable, reason] = await read<readonly [boolean, number]>('neverRevealable', [appId]);
  const ordering = await read<readonly [bigint, bigint, bigint, boolean]>('orderingProof', [appId]);
  return { app, neverRevealable, reason, ordering };
}

export async function nextJobId(): Promise<bigint> {
  if (!deployed) return 0n;
  return read<bigint>('nextJobId', []);
}

export const chainIdOk = async () => (await pub.getChainId()) === CHAIN_ID;
