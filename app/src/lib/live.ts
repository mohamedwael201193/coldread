// Live reads for the judge-facing pages. Everything here comes from the
// contract or the receipt on Diana at the moment of the visit; nothing is
// written down by hand. When a read fails the caller says so.
import { useQuery } from '@tanstack/react-query';
import { contractAddress, deployed } from './config';

export interface LiveJob {
  jobId: number;
  state: string;
  employer: string;
  n: number;
  k: number;
  maxShortlist: number;
  minApplicants: number;
  maxApplications: number;
  applyDeadline: number;
  scoreCommitWindow: number;
  reviewDeadline: number;
  revealWindow: number;
  createdBlock: number;
  applicationCount: number;
  activeCount: number;
  shortlistCount: number;
  commitCount: number;
  revealCount: number;
  committed: boolean;
  committedBlock: number;
  panel: string[];
}

export interface LiveStats {
  readAt: string;
  jobs: LiveJob[];
  applications: number;
  commits: number;
  reveals: number;
  committedJobs: number;
}

export async function loadLiveJobs(): Promise<LiveStats> {
  const { nextJobId, readJob } = await import('./chain');
  const { JOB_STATE } = await import('./contract');
  const last = Number(await nextJobId());
  const jobs: LiveJob[] = [];
  for (let id = 1; id <= last; id++) {
    const { job: raw, panel, state } = await readJob(BigInt(id));
    const job = raw as unknown as Record<string, number | bigint | string | boolean> & ArrayLike<number | bigint | string | boolean>;
    const num = (name: string, i: number) => Number(job[name] ?? job[i]);
    jobs.push({
      jobId: id,
      state: JOB_STATE[state] ?? 'Unknown',
      employer: String(job.employer ?? job[0]),
      n: num('n', 3),
      k: num('k', 4),
      maxShortlist: num('maxShortlist', 5),
      minApplicants: num('minApplicants', 6),
      maxApplications: num('maxApplications', 7),
      applyDeadline: num('applyDeadline', 8),
      scoreCommitWindow: num('scoreCommitWindow', 9),
      reviewDeadline: num('reviewDeadline', 10),
      revealWindow: num('revealWindow', 11),
      createdBlock: num('createdBlock', 14),
      applicationCount: num('applicationCount', 15),
      activeCount: num('activeCount', 16),
      shortlistCount: num('shortlistCount', 17),
      commitCount: num('commitCount', 18),
      revealCount: num('revealCount', 19),
      committed: Boolean(job.committed ?? job[20]),
      committedBlock: num('committedBlock', 21),
      panel: [...(panel[0] as readonly string[])],
    });
  }
  const sum = (f: (j: LiveJob) => number) => jobs.reduce((a, j) => a + f(j), 0);
  return {
    readAt: new Date().toISOString().slice(0, 19) + 'Z',
    jobs,
    applications: sum((j) => j.applicationCount),
    commits: sum((j) => j.commitCount),
    reveals: sum((j) => j.revealCount),
    committedJobs: jobs.filter((j) => j.committed).length,
  };
}

export function useLiveJobs() {
  return useQuery({ queryKey: ['live-jobs'], queryFn: loadLiveJobs, enabled: deployed, retry: 1, staleTime: 30_000 });
}

export interface LiveTx {
  hash: string;
  found: boolean;
  status?: 'success' | 'reverted';
  blockNumber?: number;
  from?: string;
  to?: string | null;
  gasUsed?: number;
  logs?: number;
  toContract?: boolean;
  fn?: string;
}

export async function loadTx(hash: string): Promise<LiveTx> {
  const { pub } = await import('./chain');
  const h = hash as `0x${string}`;
  const tx = await pub.getTransaction({ hash: h }).catch(() => null);
  if (!tx) return { hash, found: false };
  const rc = await pub.getTransactionReceipt({ hash: h }).catch(() => null);
  let fn: string | undefined;
  try {
    const { decodeFunctionData } = await import('viem');
    const { COLDREAD_ABI } = await import('./contract');
    fn = decodeFunctionData({ abi: COLDREAD_ABI, data: tx.input }).functionName;
  } catch { fn = undefined; }
  return {
    hash,
    found: true,
    status: rc?.status,
    blockNumber: rc ? Number(rc.blockNumber) : undefined,
    from: tx.from,
    to: tx.to,
    gasUsed: rc ? Number(rc.gasUsed) : undefined,
    logs: rc ? rc.logs.length : undefined,
    toContract: !!tx.to && !!contractAddress && tx.to.toLowerCase() === contractAddress.toLowerCase(),
    fn,
  };
}

export function useTx(hash: string) {
  return useQuery({ queryKey: ['tx', hash], queryFn: () => loadTx(hash), retry: 1, staleTime: 60_000 });
}
