// API client for the Coldread relayer API (Vercel project `coldread-api`,
// built by the backend track). All calls are plain JSON; no secret ever
// goes in a request body, URL, log or error report — the no-secret network
// test (e2e/privacy.spec.ts) records every request of a full apply and
// greps it. Until the API is live, calls fail fast and callers fall back
// to the committed snapshot (src/data/snapshot.json), labelled honestly.
import { z } from 'zod';
import { API_BASE } from './config';

export const HealthSchema = z.object({
  ok: z.boolean().optional(),
  rpcOk: z.boolean().optional(),
  lastBlock: z.string().optional(),
  window: z.object({ live: z.boolean() }).passthrough().optional(),
  contract: z.string().optional(),
  relayerBalance: z.string().optional(),
  funderBalance: z.string().optional(),
});
export type Health = z.infer<typeof HealthSchema>;

async function getJson(path: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) } });
  if (!res.ok) throw new Error(`API ${path} failed (HTTP ${res.status}).`);
  return res.json();
}

export const fetchHealth = async (): Promise<Health> => HealthSchema.parse(await getJson('/api/health'));

/** Fund a throwaway account (PoW + rate limit, only while a job is Open). */
export async function fundThrowaway(jobId: bigint, address: string, pow: { nonce: string; solution: string }): Promise<{ tx: string }> {
  const j = (await getJson('/api/fund', {
    method: 'POST',
    body: JSON.stringify({ jobId: jobId.toString(), address, pow }),
  })) as { tx?: string };
  if (!j.tx) throw new Error('Funder returned no tx hash.');
  return { tx: j.tx };
}

/** Submit a signed action through the relayer. `calldata` is the EVM call the relayer sends. */
export async function submitTx(calldata: string, kind: string): Promise<{ tx: string }> {
  const j = (await getJson('/api/tx', {
    method: 'POST',
    body: JSON.stringify({ calldata, kind }),
  })) as { tx?: string };
  if (!j.tx) throw new Error('Relayer returned no tx hash.');
  return { tx: j.tx };
}

/** Collect a panel signature for the shortlist (public data). */
export async function submitPanelSig(jobId: bigint, memberIdx: number, digest: string, sig: string): Promise<void> {
  await getJson('/api/panel/sig', {
    method: 'POST',
    body: JSON.stringify({ jobId: jobId.toString(), memberIdx, digest, sig }),
  });
}

export async function fetchPanelSigs(jobId: bigint): Promise<{ memberIdx: number; digest: string; sig: string }[]> {
  const j = (await getJson(`/api/panel/sig?jobId=${jobId.toString()}`)) as { sigs?: { memberIdx: number; digest: string; sig: string }[] };
  return j.sigs ?? [];
}

/** Indexer: jobs list (LIVE from logs) — falls back to snapshot when the API is down. */
export interface JobSummary {
  jobId: string;
  label: string;
  title: string;
  state: string;
  n: number;
  k: number;
  maxShortlist: number;
  applicationCount: number;
  activeCount: number;
  applyDeadline: number;
  reviewDeadline: number;
  fee: string;
}
export async function fetchJobs(): Promise<JobSummary[]> {
  const j = (await getJson('/api/jobs')) as { jobs?: JobSummary[] };
  return j.jobs ?? [];
}
