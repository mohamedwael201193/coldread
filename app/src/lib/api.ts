// API client for the Coldread relayer API (Vercel project `coldread-api`,
// built by the backend track). All calls are plain JSON; no secret ever
// goes in a request body, URL, log or error report — the no-secret network
// test (e2e/privacy.spec.ts) records every request of a full apply and
// greps it. Until the API is live, calls fail fast and callers fall back
// to the committed snapshot (src/data/snapshot.json), labelled honestly.
import { z } from 'zod';
import { API_BASE } from './config';

// The server answers {ok, rpcOk, lastBlock, contract, codeMatch, relayer:{address,balanceUqor,window},
// funder:{address,balanceUqor}}. The app reads a flat shape, so the schema flattens it.
const ServerHealthSchema = z.object({
  ok: z.boolean().optional(),
  rpcOk: z.boolean().optional(),
  lastBlock: z.string().optional(),
  contract: z.string().optional(),
  relayer: z.object({
    balanceUqor: z.string().nullable().optional(),
    window: z.object({ live: z.boolean() }).passthrough().nullable().optional(),
  }).passthrough().optional(),
  funder: z.object({ balanceUqor: z.string().nullable().optional() }).passthrough().optional(),
}).passthrough();
export const HealthSchema = ServerHealthSchema.transform((h) => ({
  ok: h.ok,
  rpcOk: h.rpcOk,
  lastBlock: h.lastBlock,
  contract: h.contract,
  window: h.relayer?.window ?? undefined,
  relayerBalance: h.relayer?.balanceUqor ?? undefined,
  funderBalance: h.funder?.balanceUqor ?? undefined,
}));
export type Health = z.infer<typeof HealthSchema>;

/** An API failure with the HTTP status and the server's error code kept apart, so the UI can explain it. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Hours until the funder's daily counters reset (00:00 UTC), rounded up, at least 1. */
export function hoursUntilUtcMidnight(now: Date = new Date()): number {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(1, Math.ceil((next - now.getTime()) / 3_600_000));
}

/**
 * Plain-language text for a failed funding drip: what happened, when to retry, and a way forward that
 * needs no funder (send the throwaway address a little QOR from any wallet, then press Apply again:
 * the page sees the balance and skips the drip).
 */
export function explainFundError(e: unknown, address: string, now: Date = new Date()): string {
  const raw = e instanceof Error ? e.message : String(e);
  const code = e instanceof ApiError ? e.code : '';
  const way = `Or fund it yourself now: send 0.1 QOR (testnet) from any wallet, for example QoreX's send screen, to your throwaway address ${address}, then press Apply again. The page sees the balance and skips the drip.`;
  if (code === 'IpDailyLimit') {
    return `The free funding drip is limited to a few per day for each network address, and yours (or the network you share) has used them. It resets at 00:00 UTC, in about ${hoursUntilUtcMidnight(now)} hour(s). ${way}`;
  }
  if (code === 'FunderDailyCap') {
    return `The shared funder has given out its daily total, so no drip is available right now. It resets at 00:00 UTC, in about ${hoursUntilUtcMidnight(now)} hour(s). ${way}`;
  }
  if (code === 'JobNotOpen') return 'This job is no longer open for applications, so the page cannot fund an application for it. Pick an open job.';
  return `The funding drip failed (${raw}). Try again in a minute. ${way}`;
}

async function getJson(path: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) } });
  if (!res.ok) {
    let detail = '';
    let code = '';
    try { const b = (await res.json()) as { error?: { code?: string; message?: string } }; if (b?.error?.message) { code = b.error.code ?? 'Error'; detail = ` ${code}: ${b.error.message}`; } } catch { /* no body */ }
    throw new ApiError(`API ${path} failed (HTTP ${res.status}).${detail}`, res.status, code);
  }
  return res.json();
}

export const fetchHealth = async (): Promise<Health> => HealthSchema.parse(await getJson('/api/health'));

async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}
function leadingZeroBits(hex: string): number {
  let bits = 0;
  for (let i = 0; i < hex.length; i += 2) {
    const byte = parseInt(hex.slice(i, i + 2), 16);
    if (byte === 0) { bits += 8; continue; }
    return bits + Math.clz32(byte) - 24;
  }
  return bits;
}

/**
 * Fund a throwaway account (only while a job is Open): GET /api/fund?address&jobId returns a
 * challenge token "<challenge>.<expiresAt>.<binding>" and the PoW bit count; the nonce solves
 * sha256("<challenge>|<nonce>") with that many leading zero bits; POST /api/fund {address,
 * jobId, challenge: <whole token>, nonce} answers {txHash}.
 */
export async function fundThrowaway(jobId: bigint, address: string): Promise<{ tx: string }> {
  const g = (await getJson(`/api/fund?address=${encodeURIComponent(address)}&jobId=${jobId.toString()}`)) as { challenge?: string; bits?: number };
  if (!g.challenge || typeof g.bits !== 'number') throw new Error('Funder returned no challenge.');
  const head = g.challenge.split('.')[0] ?? '';
  let nonce = 0;
  while (leadingZeroBits(await sha256Hex(`${head}|${nonce}`)) < g.bits) {
    nonce += 1;
    if (nonce > 20_000_000) throw new Error('Proof of work not solved.');
  }
  const j = (await getJson('/api/fund', {
    method: 'POST',
    body: JSON.stringify({ address, jobId: jobId.toString(), challenge: g.challenge, nonce: String(nonce) }),
  })) as { txHash?: string };
  if (!j.txHash) throw new Error('Funder returned no tx hash.');
  return { tx: j.txHash };
}

/** Submit a signed action through the relayer. `calldata` is the EVM call the relayer sends (POST /api/tx {data}). */
export async function submitTx(calldata: string, _kind: string): Promise<{ tx: string; block?: string }> {
  const j = (await getJson('/api/tx', {
    method: 'POST',
    body: JSON.stringify({ data: calldata }),
  })) as { txHash?: string; blockNumber?: string };
  if (!j.txHash) throw new Error('Relayer returned no tx hash.');
  return { tx: j.txHash.startsWith('0x') ? j.txHash : `0x${j.txHash}`, block: j.blockNumber };
}

/** Store a panel member's shortlist signature (public data). The API verifies it against the member's pinned ML-DSA-87 key before it keeps it. */
export async function submitPanelSig(jobId: bigint, memberIdx: number, digest: string, sigDeadline: bigint, signature: string): Promise<void> {
  await getJson('/api/panel/sig', {
    method: 'POST',
    body: JSON.stringify({ jobId: jobId.toString(), memberIdx, digest, sigDeadline: sigDeadline.toString(), signature }),
  });
}

export interface StoredSig { memberIdx: number; digest: string; sigDeadline: string; signature: string }
/** Every stored shortlist signature for a job, grouped by digest. */
export async function fetchPanelSigs(jobId: bigint): Promise<Record<string, StoredSig[]>> {
  const j = (await getJson(`/api/panel/sigs/${jobId.toString()}`)) as { byDigest?: Record<string, StoredSig[]> };
  return j.byDigest ?? {};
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
  // The API has no jobs-list route. The list is read straight from the
  // contract (nextJobId + getJob per id), so every row is a real on-chain job.
  const { nextJobId, readJob } = await import('./chain');
  const { JOB_STATE } = await import('./contract');
  const last = Number(await nextJobId()); // the counter holds the last job id created
  const out: JobSummary[] = [];
  for (let id = Math.max(1, last - 19); id <= last; id++) { // newest 20 jobs at most
    const { job: raw, state } = await readJob(BigInt(id));
    // viem returns the getJob struct as a named object; fall back to tuple order.
    const job = raw as unknown as Record<string, number | bigint> & ArrayLike<number | bigint>;
    const f = (name: string, i: number) => Number(job[name] ?? job[i]);
    out.push({
      jobId: String(id),
      label: 'ON-CHAIN',
      title: id === 1 ? 'LAB sample job #1 (on chain)' : `On-chain job #${id}`,
      state: JOB_STATE[state] ?? 'Unknown',
      n: f('n', 3),
      k: f('k', 4),
      maxShortlist: f('maxShortlist', 5),
      applicationCount: f('applicationCount', 15),
      activeCount: f('activeCount', 16),
      applyDeadline: f('applyDeadline', 8),
      reviewDeadline: f('reviewDeadline', 10),
      fee: 'No fee set by the owner',
    });
  }
  return out;
}
