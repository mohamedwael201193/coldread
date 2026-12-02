// Post a real job from a QoreX wallet. Deferred module (import() only).
//
//   meta    the job document (title, questions, rubric) plus the pinned
//           recipient cards; keccak256(meta) becomes metaHash
//   params  panel, KEM hashes, threshold, caps, deadlines, nonce
//   digest  D_CREATE over paramsHash; QoreX signs it with the employer's
//           registered ML-DSA-87 key; the contract verifies it with pqcVerify
//   send    the relayer submits createJob (msg.sender never authorises)
import { decodeEventLog, encodeFunctionData, keccak256, toHex, type Address, type Hex } from 'viem';
import { COLDREAD_ABI } from './contract';
import { pub } from './chain';
import { COLDREAD_ADDRESS } from './config';
import { digestCreate, paramsHash } from './digests';
import { submitTx } from './api';
import type { AccountReadiness } from './accountCheck';
import type { JobDoc } from './jobMeta';

const abi = COLDREAD_ABI as never;
const CONTRACT = COLDREAD_ADDRESS as Address;
const ZERO = '0x0000000000000000000000000000000000000000' as Address;

export interface Timing { applyS: number; commitS: number; reviewS: number; revealS: number }

export interface Prepared {
  params: {
    employer: Address; panel: Address[]; panelKemHash: Hex[]; employerKemHash: Hex; threshold: number; maxShortlist: number;
    minApplicants: number; maxApplications: number; applyDeadline: bigint; scoreCommitWindow: bigint; reviewDeadline: bigint;
    revealWindow: bigint; metaHash: Hex; panelMultisig: Address; nonce: bigint; sigDeadline: bigint;
  };
  meta: Hex;
  metaBytes: number;
  digest: Hex;
}

/** An inbox key made in this browser (lib/inbox.ts): the employer's sealing keys when the wallet has none. */
export interface InboxForJob { pin: { address: string; evm: string; x25519: string; kind: 'inbox' }; kemHash: Hex }

export async function prepareJob(o: {
  employer: AccountReadiness; panel: AccountReadiness[]; doc: JobDoc; timing: Timing; maxShortlist: number; minApplicants: number;
  inbox?: InboxForJob;
}): Promise<Prepared> {
  if (o.inbox) {
    if (!o.employer.pq.ok) throw new Error('The employer wallet has no usable ML-DSA-87 key yet.');
  } else if (!o.employer.ready || !o.employer.kem.kemHash || !o.employer.card.sha256) throw new Error('The employer account is not ready.');
  for (const p of o.panel) if (!p.ready || !p.kem.kemHash || !p.card.sha256) throw new Error(`Panel member ${p.qor} is not ready.`);
  if (o.panel.some((p) => p.evm.toLowerCase() === o.employer.evm.toLowerCase())) throw new Error('The employer cannot sit on the panel.');
  if (new Set(o.panel.map((p) => p.evm.toLowerCase())).size !== o.panel.length) throw new Error('A panel member is listed twice.');
  const metaJson = {
    ...o.doc,
    label: 'LIVE',
    track: 'Encrypted Apps', project: 'coldread', sealMode: 'hybrid', consentVersion: '1',
    postedWith: 'QoreX',
    cards: o.panel.map((p) => ({ address: p.qor, evm: p.evm, sha256: p.card.sha256 })),
    employerCard: o.inbox ? o.inbox.pin : { address: o.employer.qor, evm: o.employer.evm, sha256: o.employer.card.sha256 },
  };
  const bytes = new TextEncoder().encode(JSON.stringify(metaJson));
  if (bytes.length > 8192) throw new Error(`The job text is ${bytes.length} bytes; the contract allows 8,192. Shorten the description.`);
  const meta = toHex(bytes);
  const head = await pub.getBlock();
  const now = head.timestamp;
  const nonce = (await pub.readContract({ address: CONTRACT, abi, functionName: 'employerNonce', args: [o.employer.evm] } as never)) as bigint;
  const t = o.timing;
  const applyDeadline = now + BigInt(t.applyS);
  const params = {
    employer: o.employer.evm,
    panel: o.panel.map((p) => p.evm),
    panelKemHash: o.panel.map((p) => p.kem.kemHash as Hex),
    employerKemHash: (o.inbox ? o.inbox.kemHash : o.employer.kem.kemHash) as Hex,
    threshold: Math.floor(o.panel.length / 2) + 1,
    maxShortlist: o.maxShortlist,
    minApplicants: o.minApplicants,
    maxApplications: 200,
    applyDeadline,
    scoreCommitWindow: BigInt(t.commitS),
    reviewDeadline: applyDeadline + BigInt(t.reviewS),
    revealWindow: BigInt(t.revealS),
    metaHash: keccak256(meta),
    panelMultisig: ZERO,
    nonce,
    sigDeadline: now + 900n,
  };
  const digest = digestCreate({ contract: CONTRACT, employer: params.employer, nonce, sigDeadline: params.sigDeadline, paramsHash: paramsHash(params) });
  return { params, meta, metaBytes: bytes.length, digest };
}

/** Dry-run createJob with the real signature (eth_call), then send it through the relayer and wait for the job id. */
export async function sendJob(p: Prepared, sig: Hex, onSent: (tx: Hex) => void): Promise<{ tx: Hex; block: bigint; jobId: bigint }> {
  const args = [p.params, p.meta, sig];
  try {
    await pub.simulateContract({ address: CONTRACT, abi, functionName: 'createJob', args, account: ZERO } as never);
  } catch (e) {
    const err = e as { cause?: { data?: { errorName?: string } }; shortMessage?: string };
    throw new Error(`The contract would refuse this job: ${err.cause?.data?.errorName ?? err.shortMessage ?? 'revert'}`);
  }
  const { tx } = await submitTx(encodeFunctionData({ abi, functionName: 'createJob', args } as never), 'createJob');
  onSent(tx as Hex);
  const r = await pub.waitForTransactionReceipt({ hash: tx as Hex, timeout: 90_000 });
  if (r.status !== 'success') throw new Error(`createJob reverted on chain (${tx}).`);
  for (const l of r.logs) {
    try {
      const ev = decodeEventLog({ abi, data: l.data, topics: l.topics } as never) as unknown as { eventName: string; args: { jobId: bigint } };
      if (ev.eventName === 'JobCreated') return { tx: tx as Hex, block: r.blockNumber, jobId: ev.args.jobId };
    } catch { /* another contract's log */ }
  }
  throw new Error('Mined, but no JobCreated event was found in the receipt.');
}
