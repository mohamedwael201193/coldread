// START HERE progress + local application counts (Builder 2, round 5).
//
// The apply flow writes sealed applications to cr.my-applications.v1
// (localApps.ts); the /jobs progress counter and the LAB counts read from
// that SAME store, so a completed apply shows up here with no second
// source of truth. Steps 2 (read a proof page) and 3 (check the judges
// page) are visits, recorded in cr.start-here.v1 as plain booleans —
// opening the page is the step. Nothing here is on chain: every count
// rendered from this module must be labelled local / LAB by the caller,
// never presented as an on-chain count.
//
// Safe outside a browser (vitest node env): every read degrades to
// "nothing done yet" when localStorage does not exist.
import { listLocalApps } from './localApps';
import { normalizeJobId } from './ledger';

export type StartStep = 'proof' | 'judges';

const KEY = 'cr.start-here.v1';

export interface StartProgress {
  apply: boolean;
  proof: boolean;
  judges: boolean;
  doneCount: number;
}

const hasStorage = () => typeof localStorage !== 'undefined';

function readFlags(): Record<StartStep, boolean> {
  if (!hasStorage()) return { proof: false, judges: false };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Record<StartStep, unknown>>;
    return { proof: raw.proof === true, judges: raw.judges === true };
  } catch {
    return { proof: false, judges: false };
  }
}

/** Record that a START HERE step was done by visiting its page. */
export function markStartStep(step: StartStep): void {
  if (!hasStorage()) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readFlags(), [step]: true }));
  } catch {
    // Progress is a nicety; a full/blocked store must never break the page.
  }
}

function safeListApps() {
  if (!hasStorage()) return [];
  try {
    return listLocalApps();
  } catch {
    return [];
  }
}

/** Progress for the /jobs START HERE block. `apply` is derived live from
 * the local application store: any sealed application in this browser —
 * LAB or live, any status — means step 1 was done. */
export function readStartProgress(): StartProgress {
  const flags = readFlags();
  const apply = safeListApps().length > 0;
  const doneCount = [apply, flags.proof, flags.judges].filter(Boolean).length;
  return { apply, proof: flags.proof, judges: flags.judges, doneCount };
}

/** Sealed applications in this browser for one job (job ids normalised,
 * so lab-01 counts for lab-1). Records only disappear on "Delete local
 * secrets", so this is the same count /my-applications shows. */
export function localAppCountForJob(jobId: string): number {
  const id = normalizeJobId(jobId);
  return safeListApps().filter((a) => normalizeJobId(a.jobId) === id).length;
}

/** All sealed applications in this browser, across jobs. */
export function totalLocalApps(): number {
  return safeListApps().length;
}
