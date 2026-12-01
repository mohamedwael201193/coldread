// The job document an employer pinned on chain: createJob stores
// keccak256(meta) as metaHash and emits the bytes in JobCreated. This reads
// the bytes back from the log, checks the hash, and parses the fields the
// pages show (title, description, rubric, questions). Jobs created before the
// meta carried a title return the label only.
import { useQuery } from '@tanstack/react-query';
import type { Hex } from 'viem';

export interface RubricItem { id: string; label: string; max: number }
export interface Question { id: string; label: string; maxChars: number }
export interface JobDoc {
  label?: string;
  title?: string;
  description?: string;
  employerName?: string;
  rubric?: RubricItem[];
  skillsSchema?: Question[];
  identityFields?: string[];
  purpose?: string;
}

export async function loadJobDoc(jobId: bigint): Promise<JobDoc | null> {
  const [{ readJob, pub }, { contractAddress }, { COLDREAD_ABI }, { keccak256 }] = await Promise.all([
    import('./chain'), import('./config'), import('./contract'), import('viem'),
  ]);
  const { job } = await readJob(jobId);
  const j = job as unknown as Record<string, unknown> & ArrayLike<unknown>;
  const createdBlock = BigInt(String(j.createdBlock ?? j[14]));
  const metaHash = String(j.metaHash ?? j[12]) as Hex;
  const logs = await pub.getLogs({
    address: contractAddress as Hex,
    event: COLDREAD_ABI.find((x: { type: string; name?: string }) => x.type === 'event' && x.name === 'JobCreated') as never,
    args: { jobId } as never,
    fromBlock: createdBlock,
    toBlock: createdBlock,
  });
  const meta = (logs[0] as unknown as { args?: { meta?: Hex } } | undefined)?.args?.meta;
  if (!meta || keccak256(meta).toLowerCase() !== metaHash.toLowerCase()) return null;
  try {
    const bytes = Uint8Array.from((meta.slice(2).match(/../g) ?? []).map((x) => parseInt(x, 16)));
    return JSON.parse(new TextDecoder().decode(bytes)) as JobDoc;
  } catch {
    return null;
  }
}

export function useJobDoc(jobId: bigint | null) {
  return useQuery({
    queryKey: ['jobdoc', jobId?.toString()],
    queryFn: () => loadJobDoc(jobId as bigint),
    enabled: jobId !== null && jobId > 0n,
    staleTime: 10 * 60 * 1000,
    retry: 2,
  });
}
