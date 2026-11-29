// Snapshot fallback (SKILL.md §2): a committed JSON snapshot from a real
// run renders immediately on first paint, tagged "Recorded snapshot" with
// its timestamp, then upgrades in place to LIVE when the chain/API answers.
// Never show 0, NaN or a broken spinner when the API is cold or offline.
//
// Until the contract is deployed, the snapshot carries exactly one LAB job
// (the local demo job: full local crypto, no chain tx, receipt labelled
// LAB). No live job, no invented counts.
import labJob from '../data/labJob.json';
import snapshot from '../data/snapshot.json';

export interface Snapshot {
  capturedAt: string;
  deployed: boolean;
  contract: string | null;
  chain: { chainId: number; latestBlock: number | null; latestBlockAt: string | null };
  jobs: {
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
  }[];
  note: string;
}

export const SNAPSHOT = snapshot as unknown as Snapshot;
export const LAB_JOB = labJob as {
  jobId: string;
  label: string;
  title: string;
  description: string;
  fee: { amount: string; currency: string; payer: string; status: string };
  rubric: { id: string; label: string; max: number }[];
  skillsSchema: { id: string; label: string; maxChars: number }[];
  identityFields: string[];
  identityWhy: string;
  panel: { address: string; handle: string }[];
  employer: { address: string; handle: string };
  timing: { applyDeadline: string; scoreCommitWindowS: number; reviewDeadline: string; revealWindowS: number };
  maxShortlist: number;
  minApplicants: number;
  maxApplications: number;
  retention: string;
  sealMode: string;
  consentVersion: string;
};

export const snapshotLabel = (s: Snapshot) => `Recorded snapshot · ${s.capturedAt}`;

// Block number rule (parent Round 2, finding 9): a live block below the
// recorded snapshot is a stale/lagging node, never a rewind — a live number
// must never move backwards. Show the live value only when it is at or
// ahead of the snapshot; otherwise show the snapshot, labelled as such by
// the caller. The caller must never render a live tag on a snapshot value.
export function displayBlock(live: number | null, snapshot: number): { block: number; live: boolean } {
  if (live !== null && live >= snapshot) return { block: live, live: true };
  return { block: snapshot, live: false };
}

// Fee, rendered once. The LAB job has no amount and no currency — the old
// render concatenated amount + currency + status, so the page read
// "Fee: — LAB demo — no fee set … — LAB demo" (parent finding 2026-11-29).
export function feeLine(fee: { amount: string; currency: string; status: string }) {
  const parts: string[] = [];
  if (fee.amount !== '—' && fee.amount !== '') {
    parts.push(fee.currency !== '—' && fee.currency !== '' ? `${fee.amount} ${fee.currency}` : fee.amount);
  }
  if (fee.status) parts.push(fee.status);
  return parts.join(' — ') || '—';
}
