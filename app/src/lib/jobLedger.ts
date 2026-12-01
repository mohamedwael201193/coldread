// Every transaction a job has on chain, read from the contract's events.
// Used by the proof page. Dynamic imports only (eager page).
import { useQuery } from '@tanstack/react-query';

export interface LedgerRow { event: string; block: number; tx: string; who: string }

const WHO: Record<string, (a: Record<string, unknown>, n: number) => string> = {
  JobCreated: () => 'employer (ML-DSA-87 signature on D_CREATE)',
  ApplicationSubmitted: (a) => `applicant ${String(a.applicant).slice(0, 10)}… (throwaway key)`,
  ApplicationWithdrawn: () => 'applicant',
  ScoresCommitted: (a) => `panel member ${Number(a.memberIdx) + 1}`,
  ScoresRevealed: (a) => `panel member ${Number(a.memberIdx) + 1}'s scores (anyone may submit)`,
  ShortlistCommitted: (a) => `signed by panel members ${(a.signerIdx as number[]).map((x) => Number(x) + 1).join(' and ')}`,
  KeyReleased: () => 'the shortlisted applicant (their own choice)',
  ReleaseAcked: (a, n) => (Number(a.signerIdx) === n ? 'employer ack' : `panel member ${Number(a.signerIdx) + 1} ack`) + (a.ok ? ', key opens' : ', BAD key'),
};

export async function loadLedger(jobId: bigint): Promise<LedgerRow[]> {
  const ops = await import('./jobOps');
  const snap = await ops.loadJob(jobId);
  const names = ['JobCreated', 'ApplicationSubmitted', 'ApplicationWithdrawn', 'ScoresCommitted', 'ScoresRevealed', 'ShortlistCommitted', 'KeyReleased'];
  const all = (await Promise.all(names.map((e) => ops.logsFor(e, { jobId }, snap.createdBlock)))).flat();
  const appIds = snap.apps.filter((a) => a.status === 4).map((a) => a.appId);
  const acks = (await Promise.all(appIds.map((appId) => ops.logsFor('ReleaseAcked', { appId }, snap.createdBlock)))).flat();
  return [...all, ...acks]
    .map((l) => ({ event: l.eventName as string, block: Number(l.blockNumber), tx: l.transactionHash as string, who: (WHO[l.eventName] ?? (() => ''))(l.args, snap.n) }))
    .sort((a, b) => a.block - b.block);
}

export const useLedger = (jobId: number) =>
  useQuery({ queryKey: ['ledger', jobId], queryFn: () => loadLedger(BigInt(jobId)), staleTime: 60_000, retry: 1 });
