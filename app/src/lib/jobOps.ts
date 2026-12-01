// Wallet-mode job reads and actions, shared by the employer desk and the
// panel desk. Every read is a contract view or a log; every action is a
// digest the wallet signs and a call the relayer sends. Deferred module:
// loaded with import() so the boot bundle stays crypto-free.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { encodeFunctionData, keccak256, type Address, type Hex } from 'viem';
import { COLDREAD_ABI, JOB_STATE } from './contract';
import { pub } from './chain';
import { COLDREAD_ADDRESS } from './config';
import { submitTx } from './api';
import { hexToBytes, decryptIdentity } from './identity';
import { openKey, openSkills, type SealKeyPair } from './seal';
import { kCommitOf } from './digests';

export const CONTRACT = COLDREAD_ADDRESS as Address;
const abi = COLDREAD_ABI as any;
export const rd = (fn: string, args: unknown[]) => (pub as any).readContract({ address: CONTRACT, abi, functionName: fn, args });

/** getLogs in chunks (the RPC caps a range at 10,000 blocks). */
export async function logsFor(eventName: string, args: Record<string, unknown>, from: bigint): Promise<any[]> {
  const ev = abi.find((x: any) => x.type === 'event' && x.name === eventName);
  const latest = await pub.getBlockNumber();
  const out: any[] = [];
  for (let s = from; s <= latest; s += 9000n) {
    const e = s + 8999n > latest ? latest : s + 8999n;
    out.push(...(await (pub as any).getLogs({ address: CONTRACT, event: ev, args, fromBlock: s, toBlock: e })));
  }
  return out;
}

export const APP_STATUS = ['None', 'Applied', 'Withdrawn', 'Shortlisted', 'Released'];

export interface AppRow {
  appId: Hex;
  applicant: Address;
  status: number;
  kCommit: Hex;
  envHash: Hex;
  skillsEnvelope?: Hex;
  identityCt?: Hex;
  releaseEnvelope?: Hex;
  appliedBlock: bigint;
}

export interface JobSnapshot {
  jobId: bigint;
  job: any;
  state: string;
  stateNum: number;
  employer: Address;
  panel: Address[];
  commits: Hex[];
  docs: Hex[];
  apps: AppRow[];
  createdBlock: bigint;
  activeCount: number;
  maxShortlist: number;
  k: number;
  n: number;
  reviewDeadline: bigint;
  committed: boolean;
}

const ZERO32 = ('0x' + '00'.repeat(32)) as Hex;
export const isSet = (h: Hex) => h && h !== ZERO32;

export async function loadJob(jobId: bigint): Promise<JobSnapshot> {
  const j: any = await rd('getJob', [jobId]);
  const employer = (j.employer ?? j[0]) as Address;
  if (!employer || /^0x0{40}$/i.test(employer)) throw new Error(`Job ${jobId} does not exist on chain.`);
  const stateNum = Number(await rd('stateOf', [jobId]));
  const [panel] = (await rd('panelOf', [jobId])) as [Address[], Hex[], Hex[]];
  const [commits, docs] = (await rd('scoreStatus', [jobId])) as [Hex[], Hex[]];
  const createdBlock = BigInt(j.createdBlock ?? j[14]);
  const ids = (await rd('jobAppIds', [jobId, 0n, 250n])) as Hex[];
  const [subs, rels] = await Promise.all([
    logsFor('ApplicationSubmitted', { jobId }, createdBlock),
    logsFor('KeyReleased', { jobId }, createdBlock),
  ]);
  const apps: AppRow[] = [];
  for (const id of ids) {
    const a: any = await rd('getApp', [id]);
    const sub = subs.find((l) => l.args.appId === id);
    const rel = rels.find((l) => l.args.appId === id);
    apps.push({
      appId: id,
      applicant: (a.applicant ?? a[0]) as Address,
      status: Number(a.status ?? a[7]),
      kCommit: (a.kCommit ?? a[4]) as Hex,
      envHash: (a.envHash ?? a[8]) as Hex,
      skillsEnvelope: sub?.args.skillsEnvelope,
      identityCt: sub?.args.identityCt,
      releaseEnvelope: rel?.args.envelope,
      appliedBlock: BigInt(a.appliedBlock ?? a[5]),
    });
  }
  return {
    jobId, job: j, stateNum, state: JOB_STATE[stateNum] ?? 'Unknown', employer, panel: [...panel],
    commits: [...commits], docs: [...docs], apps, createdBlock,
    activeCount: Number(j.activeCount ?? j[16]), maxShortlist: Number(j.maxShortlist ?? j[5]),
    k: Number(j.k ?? j[4]), n: Number(j.n ?? j[3]), reviewDeadline: BigInt(j.reviewDeadline ?? j[10]),
    committed: Boolean(j.committed ?? j[20]),
  };
}

/** Send a contract call through the relayer and wait for the receipt. */
export async function relay(fn: string, args: unknown[]): Promise<{ tx: Hex; block: bigint; logs: any[] }> {
  const { tx } = await submitTx(encodeFunctionData({ abi, functionName: fn, args } as never), fn);
  const r = await pub.waitForTransactionReceipt({ hash: tx as Hex, timeout: 90_000 });
  if (r.status !== 'success') throw new Error(`The transaction ${tx} reverted on chain.`);
  return { tx: tx as Hex, block: r.blockNumber, logs: r.logs };
}

/** Ask the contract itself whether a call would pass (eth_call, nothing mined). */
export async function simulate(fn: string, args: unknown[], from: Address): Promise<void> {
  try { await (pub as any).simulateContract({ address: CONTRACT, abi, functionName: fn, args, account: from }); }
  catch (e: any) { const n = e?.cause?.data?.errorName ?? e?.cause?.reason ?? e?.shortMessage ?? 'revert'; throw new Error(`The contract refuses this: ${n}`); }
}

/** Open one applicant's skills with the holder's seal keys. Identity stays sealed. */
export function openAnswers(keys: SealKeyPair, row: AppRow, jobId: bigint): Record<string, string> {
  if (!row.skillsEnvelope) throw new Error('No skills envelope in the log.');
  const pt = JSON.parse(new TextDecoder().decode(openSkills(keys, hexToBytes(row.skillsEnvelope), jobId, row.appId)));
  return (pt.answers ?? {}) as Record<string, string>;
}

/** Open a released key, check it against the on-chain commitment, decrypt the identity. */
export async function openRelease(keys: SealKeyPair, row: AppRow, jobId: bigint): Promise<{ ok: boolean; identity: Record<string, string> | null }> {
  if (!row.releaseEnvelope) throw new Error('This application has no released key yet.');
  const env = hexToBytes(row.releaseEnvelope);
  if (keccak256(env) !== row.envHash) throw new Error('The released envelope does not match the hash on chain.');
  const K = openKey(keys, env, row.appId);
  const ok = kCommitOf(row.appId, K) === row.kCommit;
  if (!ok || !row.identityCt) return { ok, identity: null };
  const pt = await decryptIdentity(K, CONTRACT, jobId, row.applicant, hexToBytes(row.identityCt));
  return { ok, identity: JSON.parse(new TextDecoder().decode(pt)) as Record<string, string> };
}

export async function ackOf(appId: Hex, signerIdx: number): Promise<number> {
  return Number(await rd('acks', [appId, signerIdx]));
}
