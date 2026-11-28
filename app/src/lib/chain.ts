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
import { CHAIN_ID, COLDREAD_ADDRESS, EVM_RPC, dianaChain } from './config';
import { COLDREAD_ABI } from './contract';

export const pub = createPublicClient({ chain: dianaChain, transport: http(EVM_RPC) });
export const deployed = COLDREAD_ADDRESS !== '';
export const contractAddress = COLDREAD_ADDRESS;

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
export async function readJob(jobId: bigint) {
  if (!deployed) throw new Error('Contract not deployed yet.');
  const address = COLDREAD_ADDRESS as Address;
  const [job, panel, scores] = await Promise.all([
    pub.readContract({ address, abi: COLDREAD_ABI, functionName: 'getJob', args: [jobId] }),
    pub.readContract({ address, abi: COLDREAD_ABI, functionName: 'panelOf', args: [jobId] }),
    pub.readContract({ address, abi: COLDREAD_ABI, functionName: 'scoreStatus', args: [jobId] }),
  ]);
  const state = await pub.readContract({ address, abi: COLDREAD_ABI, functionName: 'stateOf', args: [jobId] });
  return { job, panel, scores, state };
}

export async function readApp(appId: Hex) {
  if (!deployed) throw new Error('Contract not deployed yet.');
  const app = await pub.readContract({
    address: COLDREAD_ADDRESS as Address,
    abi: COLDREAD_ABI,
    functionName: 'getApp',
    args: [appId],
  });
  const [neverRevealable, reason] = await pub.readContract({
    address: COLDREAD_ADDRESS as Address,
    abi: COLDREAD_ABI,
    functionName: 'neverRevealable',
    args: [appId],
  });
  const ordering = await pub.readContract({
    address: COLDREAD_ADDRESS as Address,
    abi: COLDREAD_ABI,
    functionName: 'orderingProof',
    args: [appId],
  });
  return { app, neverRevealable, reason, ordering };
}

export async function nextJobId(): Promise<bigint> {
  if (!deployed) return 0n;
  return pub.readContract({ address: COLDREAD_ADDRESS as Address, abi: COLDREAD_ABI, functionName: 'nextJobId' });
}

export const chainIdOk = async () => (await pub.getChainId()) === CHAIN_ID;
