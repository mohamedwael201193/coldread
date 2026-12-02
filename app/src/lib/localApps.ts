// Local application records (public data only: appIds, hashes, blocks).
// Secrets (master, K, salts) live ONLY in the encrypted vault (store.ts).
// localStorage is fine for these records: everything here is public on
// chain once submitted, and LAB receipts are labelled LAB.
import type { Hex } from 'viem';

export interface LocalApp {
  appId: Hex;
  jobId: string;
  applicant: string;
  skillsHash: Hex;
  identityHash: Hex;
  kCommit: Hex;
  tx?: string;
  fundTx?: string;
  registerTx?: string;
  block?: number;
  mode: 'LIVE' | 'LAB';
  createdAt: string;
  status: 'Applied' | 'Shortlisted' | 'Released' | 'Withdrawn';
  scoreSalt?: Hex;
}

const KEY = 'cr.my-applications.v1';

export function listLocalApps(): LocalApp[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as LocalApp[];
  } catch {
    return [];
  }
}

export function saveLocalApp(app: LocalApp): void {
  const list = listLocalApps().filter((a) => a.appId !== app.appId);
  list.unshift(app);
  localStorage.setItem(KEY, JSON.stringify(list));
}

export function updateLocalApp(appId: Hex, patch: Partial<LocalApp>): void {
  const list = listLocalApps().map((a) => (a.appId === appId ? { ...a, ...patch } : a));
  localStorage.setItem(KEY, JSON.stringify(list));
}

export function deleteLocalApp(appId: Hex): void {
  localStorage.setItem(KEY, JSON.stringify(listLocalApps().filter((a) => a.appId !== appId)));
}

export const vaultKeyFor = (appId: Hex) => `cr.app.${appId}.master`;
export const saltKeyFor = (appId: Hex, jobId: string, memberIdx: number) =>
  `cr.app.${appId}.salt.${jobId}.${memberIdx}`;

/** LAB sample: sealed envelopes are public ciphertext, so the LAB reviewer can
 * read them from localStorage (same-browser demo). Live envelopes come from
 * the chain's event logs, never from here. */
export interface LabEnvelope {
  appId: Hex;
  jobId: string;
  applicant: string;
  skillsEnvelopeB64: string;
  identityCtB64: string;
  skillsHash: Hex;
  identityHash: Hex;
  kCommit: Hex;
}
const LAB_ENV_KEY = 'cr.lab-envelopes.v1';
export function saveLabEnvelope(e: LabEnvelope): void {
  const list = listLabEnvelopes().filter((x) => x.appId !== e.appId);
  list.unshift(e);
  localStorage.setItem(LAB_ENV_KEY, JSON.stringify(list));
}
export function listLabEnvelopes(): LabEnvelope[] {
  try {
    return JSON.parse(localStorage.getItem(LAB_ENV_KEY) ?? '[]') as LabEnvelope[];
  } catch {
    return [];
  }
}
