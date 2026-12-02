// Live counts for the "Live on Diana now" panel. One pass over every event
// the contract has emitted since its deploy block, read in this tab from the
// public Diana RPC (no API, no cache). tools/live-stats.mjs prints the same
// numbers from a terminal. Dynamic imports only: the landing page is eager.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery } from '@tanstack/react-query';
import { deployed } from './config';

export const DEPLOY_BLOCK = 10_993_242n;
const STEP = 9_000n;

export interface ChainStats {
  head: number;
  readAt: string;
  ms: number;
  events: number;
  jobs: number;
  applications: number;
  withdrawn: number;
  scoreCommits: number;
  scoreReveals: number;
  shortlists: number;
  shortlistSignatures: number;
  keysReleased: number;
  namesOpenedByEmployer: number;
  neverOpenable: number;
  sealedBytesOnChain: number;
  distinctAccounts: number;
  /** Signatures the contract checked with pqcVerify (0x0A01) in successful transactions. */
  mldsaVerifiedOnChain: number;
}

export async function loadChainStats(): Promise<ChainStats> {
  const t0 = performance.now();
  const [{ pub }, { COLDREAD_ABI }, { COLDREAD_ADDRESS }, { decodeEventLog }] = await Promise.all([
    import('./chain'), import('./contract'), import('./config'), import('viem'),
  ]);
  const head = await pub.getBlockNumber();
  const ranges: [bigint, bigint][] = [];
  for (let s = DEPLOY_BLOCK; s <= head; s += STEP) ranges.push([s, s + STEP - 1n > head ? head : s + STEP - 1n]);
  const logs: any[] = [];
  for (let i = 0; i < ranges.length; i += 6) {
    const part = await Promise.all(ranges.slice(i, i + 6).map(([fromBlock, toBlock]) =>
      (pub as any).getLogs({ address: COLDREAD_ADDRESS, fromBlock, toBlock })));
    logs.push(...part.flat());
  }
  const ev = logs.flatMap((l) => {
    try { return [decodeEventLog({ abi: COLDREAD_ABI, data: l.data, topics: l.topics }) as any]; } catch { return []; }
  });
  const by = (n: string) => ev.filter((e) => e.eventName === n);
  const created = by('JobCreated');
  const apps = by('ApplicationSubmitted');
  const panelSize = new Map(created.map((e) => [String(e.args.jobId), e.args.panel.length as number]));
  const appJob = new Map(apps.map((e) => [e.args.appId as string, String(e.args.jobId)]));
  const acks = by('ReleaseAcked');
  const shortlists = by('ShortlistCommitted');
  const shortlistSignatures = shortlists.reduce((a, e) => a + e.args.signerIdx.length, 0);
  const released = by('KeyReleased').length;
  const accounts = new Set<string>();
  for (const e of created) { accounts.add(e.args.employer.toLowerCase()); for (const p of e.args.panel) accounts.add(p.toLowerCase()); }
  for (const e of apps) accounts.add(e.args.applicant.toLowerCase());
  const s = {
    jobs: created.length,
    applications: apps.length,
    withdrawn: by('ApplicationWithdrawn').length,
    scoreCommits: by('ScoresCommitted').length,
    scoreReveals: by('ScoresRevealed').length,
    shortlists: shortlists.length,
    shortlistSignatures,
    keysReleased: released,
    namesOpenedByEmployer: acks.filter((e) => e.args.ok && Number(e.args.signerIdx) === panelSize.get(appJob.get(e.args.appId) ?? '')).length,
    neverOpenable: apps.length - released,
    sealedBytesOnChain: apps.reduce((a, e) => a + (e.args.skillsEnvelope.length - 2) / 2 + (e.args.identityCt.length - 2) / 2, 0),
    distinctAccounts: accounts.size,
  };
  return {
    ...s,
    head: Number(head),
    readAt: new Date().toISOString().slice(0, 19) + 'Z',
    ms: Math.round(performance.now() - t0),
    events: ev.length,
    mldsaVerifiedOnChain: s.jobs + s.applications + s.withdrawn + s.scoreCommits + shortlistSignatures + released + acks.length,
  };
}

export function useChainStats() {
  return useQuery({ queryKey: ['chain-stats'], queryFn: loadChainStats, enabled: deployed, retry: 1, staleTime: 60_000 });
}
