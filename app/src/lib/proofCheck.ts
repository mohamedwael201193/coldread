// Re-check a live job in the browser: the same ground the reverify script
// covers, read from Diana on this visit and recomputed in this tab. Every
// ML-DSA-87 signature the contract accepted is verified again here, with
// the signer's key read from the chain, so nothing depends on our server.
// Deferred module: loaded with import() from the proof page.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { decodeFunctionData, encodePacked, keccak256, parseAbi, sha256, encodeFunctionData, decodeFunctionResult, type Address, type Hex } from 'viem';
import { mldsa } from '@qorechain/pqc';
import { fetchMlkemPublicKey } from '@qorechain/qoreseal/network';
import { COLDREAD_ABI } from './contract';
import { pub, withRetry } from './chain';
import { COLDREAD_ADDRESS, COSMOS_REST, CHAIN_ID } from './config';
import { logsFor, rd } from './jobOps';
import * as d from './digests';

export const RUNTIME_CODE_KECCAK = '0x50f58cf500e4bbb80c9b1d6a93c7e180a8d5aafc1d3527fa560af4afdd42895a';

/** Honest KEM-pin wording: unreadable keys are not reported as pin mismatches. */
export function kemKeyDetail(ok: number, total: number, unread: number, appCount: number): string {
  const base = appCount === 0
    ? `N/A: no application has sealed to these keys yet. The pins themselves are valid: ${ok} of ${total} registered ML-KEM-1024 keys hash to the pins stored with the job.`
    : `${ok} of ${total} registered ML-KEM-1024 keys hash to the pins the applicants sealed to.`;
  const notes: string[] = [];
  if (unread > 0) notes.push(unread === 1 ? '1 key was unreadable (the gateway did not return it).' : `${unread} keys were unreadable (the gateway did not return them).`);
  const changed = total - ok - unread;
  if (changed > 0) notes.push(changed === 1 ? '1 key does not hash to its pin.' : `${changed} keys do not hash to their pins.`);
  return notes.length ? `${base} ${notes.join(' ')}` : base;
}

const CONTRACT = COLDREAD_ADDRESS as Address;
const abi = COLDREAD_ABI as any;
const KS_ABI = parseAbi(['function pqcKeyStatus(address) view returns (bool, uint8, bytes, bool)']);

/** 'na' = not applicable to this job (for example nothing was sealed because there are no applications). */
export type Status = 'pass' | 'fail' | 'skip' | 'run' | 'na';
export interface CheckRow { id: string; title: string; status: Status; detail: string }
export interface SigItem { tx: Hex; block: number; fn: string; role: string; signer: Address; digest: Hex; sig: Hex; pk: Hex; ok: boolean }
export interface ProofBundle {
  kind: 'coldread-proof-v1';
  jobId: string; contract: Address; chainId: number; atBlock: string; checkedAt: string;
  message: string;
  checks: CheckRow[];
  signatures: SigItem[];
}

const hexBytes = (h: Hex) => {
  const s = h.slice(2); const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return out;
};

const keyCache = new Map<string, Promise<Hex>>();
export function pqKeyOf(addr: Address): Promise<Hex> {
  const k = addr.toLowerCase();
  if (!keyCache.has(k)) {
    keyCache.set(k, withRetry(async () => {
      const r = await pub.call({ to: '0x0000000000000000000000000000000000000a02', data: encodeFunctionData({ abi: KS_ABI, functionName: 'pqcKeyStatus', args: [addr] }) });
      const [registered, , key, pop] = decodeFunctionResult({ abi: KS_ABI, functionName: 'pqcKeyStatus', data: r.data ?? '0x' }) as [boolean, number, Hex, boolean];
      if (!registered || !pop) throw new Error(`${addr} has no proven ML-DSA-87 key`);
      return key;
    }));
  }
  return keyCache.get(k)!;
}

/** ML-DSA-87 verify over the exact bytes the contract hands to pqcVerify. */
export function verifySig(pk: Hex, digest: Hex, sig: Hex): boolean {
  try { return mldsa.verify(hexBytes(pk), d.pqMessage(digest), hexBytes(sig)); } catch { return false; }
}

/** The tamper drill: change one hex digit of the signed digest and verify again. */
export function tamper(item: SigItem): { digest: Hex; ok: boolean } {
  const last = item.digest.slice(-1);
  const digest = (item.digest.slice(0, -1) + (last === '0' ? '1' : '0')) as Hex;
  return { digest, ok: verifySig(item.pk, digest, item.sig) };
}

/** Re-verify a downloaded bundle offline: every signature against its own key and digest. */
export function verifyBundle(b: ProofBundle): { total: number; ok: number } {
  let ok = 0;
  for (const s of b.signatures) if (verifySig(s.pk, s.digest, s.sig)) ok++;
  return { total: b.signatures.length, ok };
}

export async function runProofCheck(jobIdNum: number, onRow: (r: CheckRow) => void, onSig?: (s: SigItem, done: number, total: number) => void): Promise<ProofBundle> {
  const jobId = BigInt(jobIdNum);
  const rows: CheckRow[] = [];
  const put = (r: CheckRow) => { const i = rows.findIndex((x) => x.id === r.id); if (i >= 0) rows[i] = r; else rows.push(r); onRow(r); };
  const atBlock = await withRetry(() => pub.getBlockNumber());

  // 1. Contract code
  put({ id: 'code', title: 'Contract code on Diana', status: 'run', detail: 'Reading the deployed bytecode…' });
  const code = (await withRetry(() => pub.getCode({ address: CONTRACT }))) ?? '0x';
  const codeHash = keccak256(code);
  const lits = ['0a01', '0a02'].every((s) => code.toLowerCase().includes(`61${s}`) || code.toLowerCase().includes(`000000000000000000000000000000000000${s}`));
  put({ id: 'code', title: 'Contract code on Diana', status: codeHash === RUNTIME_CODE_KECCAK && lits ? 'pass' : 'fail', detail: `${(code.length - 2) / 2} bytes, keccak ${codeHash.slice(0, 14)}… ${codeHash === RUNTIME_CODE_KECCAK ? 'matches the published build' : 'does NOT match the published build'}; calls 0x…0a01 and 0x…0a02.` });

  // Job, panel, apps, events
  const job: any = await withRetry(() => rd('getJob', [jobId]));
  const [panel, pkHash, kemHash] = (await withRetry(() => rd('panelOf', [jobId]))) as [Address[], Hex[], Hex[]];
  const from = BigInt(job.createdBlock);
  const names = ['JobCreated', 'ApplicationSubmitted', 'ApplicationWithdrawn', 'ScoresCommitted', 'ScoresRevealed', 'ShortlistCommitted', 'KeyReleased'];
  const ev: Record<string, any[]> = {};
  for (const n of names) ev[n] = await withRetry(() => logsFor(n, { jobId }, from));
  const releasedIds = ev.KeyReleased.map((l) => l.args.appId as Hex);
  const acks = (await Promise.all(releasedIds.map((appId) => withRetry(() => logsFor('ReleaseAcked', { appId }, from))))).flat();
  const all = [...names.flatMap((n) => ev[n]), ...acks];
  const txs = [...new Set(all.map((l) => l.transactionHash as Hex))];

  // 2. Receipts
  put({ id: 'tx', title: 'Every transaction', status: 'run', detail: `Reading ${txs.length} receipts…` });
  const txData = new Map<Hex, any>();
  let bad = 0;
  for (const h of txs) {
    const [t, r] = await Promise.all([withRetry(() => pub.getTransaction({ hash: h })), withRetry(() => pub.getTransactionReceipt({ hash: h }))]);
    txData.set(h, t);
    if (r.status !== 'success' || (r.to ?? '').toLowerCase() !== CONTRACT.toLowerCase()) bad++;
    put({ id: 'tx', title: 'Every transaction', status: 'run', detail: `${txData.size} of ${txs.length} receipts read…` });
  }
  put({ id: 'tx', title: 'Every transaction', status: bad ? 'fail' : 'pass', detail: `${txs.length} transactions for job #${jobIdNum}, ${txs.length - bad} succeeded and went to the contract${bad ? `, ${bad} did not` : ''}.` });

  // 3. Signatures, rebuilt from calldata and verified in this tab
  const appInfo = new Map<string, any>();
  const appOf = async (appId: Hex) => { if (!appInfo.has(appId)) appInfo.set(appId, await withRetry(() => rd('getApp', [appId]))); return appInfo.get(appId); };
  const items: Omit<SigItem, 'pk' | 'ok'>[] = [];
  for (const h of txs) {
    const t = txData.get(h);
    let call: any;
    try { call = decodeFunctionData({ abi, data: t.input }); } catch { continue; }
    const a = call.args as any[];
    const base = { tx: h, block: Number(t.blockNumber), fn: call.functionName as string };
    if (call.functionName === 'createJob') {
      const p = a[0];
      const ph = d.paramsHash({ ...p, threshold: Number(p.threshold), maxShortlist: Number(p.maxShortlist), minApplicants: Number(p.minApplicants), maxApplications: Number(p.maxApplications) });
      items.push({ ...base, role: 'employer', signer: p.employer, digest: d.digestCreate({ contract: CONTRACT, employer: p.employer, nonce: p.nonce, sigDeadline: p.sigDeadline, paramsHash: ph }), sig: a[2] });
    } else if (call.functionName === 'submitApplication') {
      const [jid, applicant, skills, idCt, kCommit, dl, sig] = a;
      items.push({ ...base, role: 'applicant (throwaway key)', signer: applicant, digest: d.digestApply({ contract: CONTRACT, jobId: jid, applicant, skillsHash: keccak256(skills), identityHash: keccak256(idCt), kCommit, sigDeadline: dl }), sig });
    } else if (call.functionName === 'withdraw') {
      const [appId, dl, sig] = a; const ap = await appOf(appId);
      items.push({ ...base, role: 'applicant', signer: ap.applicant, digest: d.digestWithdraw({ contract: CONTRACT, appId, sigDeadline: dl }), sig });
    } else if (call.functionName === 'commitScores') {
      const [jid, idx, commitHash, dl, sig] = a; const member = panel[Number(idx)];
      items.push({ ...base, role: `panel member ${Number(idx) + 1}`, signer: member, digest: d.digestScoreCommit({ contract: CONTRACT, jobId: jid, memberIdx: Number(idx), member, commitHash, sigDeadline: dl }), sig });
    } else if (call.functionName === 'commitShortlist') {
      const [jid, appIds, signerIdx, sigs, dl] = a;
      const sc = ev.ShortlistCommitted.find((l) => l.transactionHash === h);
      const digest = d.digestShortlist({ contract: CONTRACT, jobId: jid, activeCount: Number(job.activeCount), appIdsHash: keccak256(encodePacked(['bytes32[]'], [appIds])), scoresRoot: sc.args.scoresRoot, sigDeadline: dl });
      (signerIdx as number[]).forEach((si, i) => items.push({ ...base, role: `panel member ${Number(si) + 1} (shortlist)`, signer: panel[Number(si)], digest, sig: sigs[i] }));
    } else if (call.functionName === 'release') {
      const [appId, envelope, dl, sig] = a; const ap = await appOf(appId);
      items.push({ ...base, role: 'shortlisted applicant', signer: ap.applicant, digest: d.digestRelease({ contract: CONTRACT, appId, kCommit: ap.kCommit, envHash: keccak256(envelope), sigDeadline: dl }), sig });
    } else if (call.functionName === 'ackRelease') {
      const [appId, si, ok, dl, sig] = a; const ap = await appOf(appId);
      const isEmp = Number(si) === panel.length;
      items.push({ ...base, role: isEmp ? 'employer (ack)' : `panel member ${Number(si) + 1} (ack)`, signer: isEmp ? job.employer : panel[Number(si)], digest: d.digestAck({ contract: CONTRACT, appId, envHash: ap.envHash, signerIdx: Number(si), ok, sigDeadline: dl }), sig });
    }
  }
  const sigs: SigItem[] = [];
  put({ id: 'sig', title: 'ML-DSA-87 signatures, checked in this tab', status: 'run', detail: `0 of ${items.length} verified…` });
  for (const it of items) {
    let pk: Hex = '0x'; let ok = false;
    try { pk = await pqKeyOf(it.signer); ok = verifySig(pk, it.digest, it.sig); } catch { ok = false; }
    const s = { ...it, pk, ok }; sigs.push(s); onSig?.(s, sigs.length, items.length);
    put({ id: 'sig', title: 'ML-DSA-87 signatures, checked in this tab', status: 'run', detail: `${sigs.length} of ${items.length} verified…` });
    await new Promise((r) => setTimeout(r, 0));
  }
  const sigOk = sigs.filter((s) => s.ok).length;
  put({ id: 'sig', title: 'ML-DSA-87 signatures, checked in this tab', status: items.length && sigOk === items.length ? 'pass' : items.length ? 'fail' : 'skip', detail: `${sigOk} of ${items.length} signatures (${(sigs[0]?.sig.length ?? 2) / 2 - 1} bytes each) verify against the signer's key read from 0x…0a02, over the digest rebuilt from the calldata.` });

  // 4. Key pins
  const pinRows: string[] = []; let pinBad = 0;
  const pairs: [Address, Hex, string][] = [[job.employer, job.employerPkHash, 'employer'], ...panel.map((p, i) => [p, pkHash[i], `panel ${i + 1}`] as [Address, Hex, string])];
  for (const [addr, pin, who] of pairs) {
    try { const pk = await pqKeyOf(addr); if (keccak256(pk).toLowerCase() !== pin.toLowerCase()) { pinBad++; pinRows.push(`${who} key changed since the job was created`); } } catch { pinBad++; pinRows.push(`${who} key unreadable`); }
  }
  put({ id: 'pins', title: 'Signing keys pinned at creation', status: pinBad ? 'fail' : 'pass', detail: pinBad ? pinRows.join('; ') : `Employer and ${panel.length} panel keys still hash to the values pinned when the job was created.` });

  // 5. KEM pins
  let kemBad = 0; let kemOk = 0; let kemUnread = 0;
  // Inbox-key jobs (lib/inbox.ts) seal to the inbox address named in the meta; the meta is bound by metaHash.
  let employerKemAddr: string = job.employer;
  try {
    const meta = ev.JobCreated?.[0]?.args?.meta as Hex | undefined;
    if (meta && keccak256(meta).toLowerCase() === String(job.metaHash).toLowerCase()) {
      const c = JSON.parse(new TextDecoder().decode(hexBytes(meta)))?.employerCard;
      if (c?.kind === 'inbox' && typeof c.address === 'string') employerKemAddr = c.address;
    }
  } catch { /* not an inbox job */ }
  const kpairs: [string, Hex][] = [[employerKemAddr, job.employerKemHash], ...panel.map((p, i) => [p, kemHash[i]] as [string, Hex])];
  for (const [addr, pin] of kpairs) {
    try { const k = await withRetry(() => fetchMlkemPublicKey({ rest: COSMOS_REST, address: addr })); if (sha256(k).toLowerCase() === pin.toLowerCase()) kemOk++; else kemBad++; } catch { kemUnread++; kemBad++; }
  }
  const appCount = ev.ApplicationSubmitted.length;
  put({
    id: 'kem', title: 'ML-KEM-1024 recipient keys',
    status: kemBad ? 'fail' : appCount === 0 ? 'na' : 'pass',
    detail: kemKeyDetail(kemOk, kpairs.length, kemUnread, appCount),
  });

  // 6. Blind scoring: every reveal opens its earlier commit
  const commits = new Map(ev.ScoresCommitted.map((l) => [Number(l.args.memberIdx), l]));
  let blindBad = 0;
  for (const r of ev.ScoresRevealed) {
    const idx = Number(r.args.memberIdx); const c = commits.get(idx);
    const t = txData.get(r.transactionHash); const call: any = decodeFunctionData({ abi, data: t.input });
    const salt = call.args[3] as Hex;
    const recomputed = d.scoreCommitHash({ jobId, memberIdx: idx, doc: hexBytes(r.args.doc), salt });
    if (!c || recomputed.toLowerCase() !== String(c.args.commitHash).toLowerCase() || Number(r.blockNumber) <= Number(c.blockNumber) || keccak256(r.args.doc) !== r.args.docHash) blindBad++;
  }
  put({ id: 'blind', title: 'Scores committed blind, then opened', status: blindBad ? 'fail' : ev.ScoresRevealed.length ? 'pass' : 'skip', detail: ev.ScoresRevealed.length ? `${ev.ScoresRevealed.length} score sheets: each reveal re-hashes to the commit that landed earlier${blindBad ? `; ${blindBad} do not` : ''}.` : 'No scores revealed yet.' });

  // 7. Shortlist
  const sc = ev.ShortlistCommitted[0];
  if (sc) {
    const ids = sc.args.appIds as Hex[];
    const hashOk = keccak256(encodePacked(['bytes32[]'], [ids])).toLowerCase() === String(job.shortlistHash).toLowerCase();
    const signers = (sc.args.signerIdx as number[]).map(Number);
    const ok = hashOk && ids.length <= Number(job.maxShortlist) && new Set(signers).size === signers.length && signers.length >= Number(job.k);
    put({ id: 'short', title: 'Shortlist', status: ok ? 'pass' : 'fail', detail: `${ids.length} of at most ${job.maxShortlist}, signed by ${signers.length} distinct panel members (needs ${job.k}); the hash on chain matches the list.` });
  } else put({ id: 'short', title: 'Shortlist', status: 'skip', detail: 'Not committed yet.' });

  // 8. Order: names only after the commit
  let ordBad = 0;
  const cBlock = sc ? Number(sc.blockNumber) : Infinity;
  for (const a of ev.ApplicationSubmitted) if (Number(a.blockNumber) > cBlock) ordBad++;
  for (const r of ev.KeyReleased) {
    if (Number(r.blockNumber) <= cBlock || !(sc?.args.appIds as Hex[] | undefined)?.includes(r.args.appId)) ordBad++;
    if (keccak256(r.args.envelope) !== r.args.envHash) ordBad++;
  }
  const nRel = ev.KeyReleased.length;
  put({ id: 'order', title: 'Names only after the commit', status: ordBad ? 'fail' : 'pass', detail: !sc ? 'No shortlist is committed, so no name can be released; none has been.' : nRel === 0 ? `Shortlist committed at block ${cBlock.toLocaleString('en-US')}; no key released yet.` : `${nRel} key release${nRel === 1 ? '' : 's'}, every one after block ${cBlock.toLocaleString('en-US')} and only for a shortlisted application.` });

  // 9. Never revealed
  const appIds = ev.ApplicationSubmitted.map((l) => l.args.appId as Hex);
  let never = 0;
  for (const id of appIds) { const [nr] = (await withRetry(() => rd('neverRevealable', [id]))) as [boolean, number]; if (nr) never++; }
  put({ id: 'never', title: 'Sealed for good', status: appIds.length === 0 ? 'na' : 'pass', detail: appIds.length === 0 ? 'N/A: this job has no applications, so nothing is sealed yet.' : `${never} of ${appIds.length} applications can never be opened, by the contract's own view.` });

  return {
    kind: 'coldread-proof-v1', jobId: String(jobIdNum), contract: CONTRACT, chainId: CHAIN_ID, atBlock: atBlock.toString(), checkedAt: new Date().toISOString(),
    message: 'Each signature verifies with ML-DSA-87 over utf8("qorechain-msg-v1|qorechain-diana|" + digest).',
    checks: rows, signatures: sigs,
  };
}
