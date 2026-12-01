// The applicant's own on-chain actions: release K after a shortlist, or
// withdraw while the job is open. Both are signed in this tab with the
// throwaway ML-DSA-87 key derived from the applicant's master (the key the
// apply step registered with proof of possession), and sent through the
// relayer. Deferred module: loaded with import() only.
import { encodeFunctionData, keccak256, type Address, type Hex } from 'viem';
import { COLDREAD_ABI } from './contract';
import { pub, readJob } from './chain';
import { COLDREAD_ADDRESS } from './config';
import { submitTx } from './api';
import { keyMaterial } from './keyderive';
import { digestRelease, digestWithdraw, kCommitOf, pqMessage } from './digests';
import { sealKey, fetchCard, verifyCard, type SealRecipient } from './seal';
import { loadLiveRecipients } from './liveRecipients';
import { bytesToHex } from './identity';
import { loadJobDoc } from './jobMeta';

const CONTRACT = COLDREAD_ADDRESS as Address;
const abi = COLDREAD_ABI as never;
export const APP_STATUS = ['None', 'Applied', 'Withdrawn', 'Shortlisted', 'Released'] as const;

export async function chainApp(appId: Hex) {
  const a = (await pub.readContract({ address: CONTRACT, abi, functionName: 'getApp', args: [appId] } as never)) as unknown as Record<string, unknown> & ArrayLike<unknown>;
  return {
    status: Number(a.status ?? a[7]),
    kCommit: (a.kCommit ?? a[4]) as Hex,
    jobId: BigInt(String(a.jobId ?? a[1])),
    releasedBlock: BigInt(String(a.releasedBlock ?? a[9])),
  };
}

async function signWith(master: Uint8Array, digest: Hex): Promise<Hex> {
  const [{ mldsa }, { deriveFromMaster }] = await Promise.all([import('@qorechain/pqc'), import('./recipient')]);
  const acct = await deriveFromMaster(master);
  return bytesToHex(mldsa.sign(acct.pqc.secretKey, pqMessage(digest)));
}

async function send(fn: string, args: unknown[], onSent?: (tx: Hex) => void) {
  const { tx } = await submitTx(encodeFunctionData({ abi, functionName: fn, args } as never), fn);
  onSent?.(tx as Hex);
  const r = await pub.waitForTransactionReceipt({ hash: tx as Hex, timeout: 90_000 });
  if (r.status !== 'success') throw new Error(`${fn} reverted on chain (${tx}).`);
  return { tx: tx as Hex, block: r.blockNumber };
}

export interface ReleasePlan { envelope: Uint8Array; recipients: number; envHash: Hex; digest: Hex; sigDeadline: bigint; revealDeadline: bigint }

/** Seal K to every panel member and the employer, each verified against the keys pinned at job creation. */
export async function planRelease(appId: Hex, jobId: bigint, master: Uint8Array): Promise<ReleasePlan> {
  const app = await chainApp(appId);
  if (app.status !== 3) throw new Error(`This application is ${APP_STATUS[app.status] ?? 'unknown'} on chain, not Shortlisted.`);
  const { K } = keyMaterial(master, jobId);
  if (kCommitOf(appId, K) !== app.kCommit) throw new Error('The key from your recovery words does not match the commitment on chain. Wrong words for this application.');
  const { job } = await readJob(jobId);
  const j = job as unknown as Record<string, unknown> & ArrayLike<unknown>;
  const revealDeadline = BigInt(String(j.revealDeadline ?? j[23]));
  if (BigInt(Math.floor(Date.now() / 1000)) > revealDeadline) throw new Error('The release window for this shortlist has closed.');
  const employerKemHash = (j.employerKemHash ?? j[2]) as Hex;
  const panel = await loadLiveRecipients(jobId);
  if (!panel) throw new Error('This job has no pinned recipient cards, so there is no real key to release to.');
  const doc = (await loadJobDoc(jobId)) as { employerCard?: { address: string; sha256: string } } | null;
  if (!doc?.employerCard) throw new Error('The job meta pins no employer card.');
  const employer: SealRecipient = await verifyCard(await fetchCard(doc.employerCard.address, doc.employerCard.sha256), doc.employerCard.address, employerKemHash);
  const envelope = sealKey({ jobId, appId, recipients: panel, sealMode: 'hybrid', employer }, K);
  const envHash = keccak256(envelope);
  const sigDeadline = BigInt(Math.floor(Date.now() / 1000) + 1800);
  const digest = digestRelease({ contract: CONTRACT, appId, kCommit: app.kCommit, envHash, sigDeadline });
  return { envelope, recipients: panel.length + 1, envHash, digest, sigDeadline, revealDeadline };
}

export async function sendRelease(appId: Hex, master: Uint8Array, plan: ReleasePlan, onSent?: (tx: Hex) => void) {
  const sig = await signWith(master, plan.digest);
  return send('release', [appId, bytesToHex(plan.envelope), plan.sigDeadline, sig], onSent);
}

export async function withdrawApp(appId: Hex, master: Uint8Array, onSent?: (tx: Hex) => void) {
  const app = await chainApp(appId);
  if (app.status !== 1) throw new Error(`This application is ${APP_STATUS[app.status] ?? 'unknown'} on chain; only an Applied application can be withdrawn.`);
  const sigDeadline = BigInt(Math.floor(Date.now() / 1000) + 1800);
  const sig = await signWith(master, digestWithdraw({ contract: CONTRACT, appId, sigDeadline }));
  return send('withdraw', [appId, sigDeadline, sig], onSent);
}
