// Panel signature store: public data only (digest + ML-DSA signature).
// Signatures are verified server-side against the member's registered key
// before storage (anti-spam). Backed by Upstash Redis REST when configured,
// in-memory otherwise (single-instance dev/test only — production MUST set
// UPSTASH_REDIS_REST_URL/TOKEN). TTL 30 days.
import { config, hasKv } from "./config.js";
import type { Hex } from "viem";

export interface StoredPanelSig {
  jobId: string;
  memberIdx: number;
  digest: Hex;
  sigDeadline: string;
  signature: Hex;
  storedAt: number;
}

const mem = new Map<string, StoredPanelSig>();

// One row per (job, digest, member): two members signing the same shortlist
// digest must both be kept, so the member index is part of the key.
function key(jobId: string, digest: Hex, memberIdx: number): string {
  return `coldread:panel-sig:${jobId}:${digest.toLowerCase()}:${memberIdx}`;
}

export async function storePanelSig(sig: StoredPanelSig): Promise<void> {
  const k = key(sig.jobId, sig.digest, sig.memberIdx);
  mem.set(k, sig);
  if (hasKv()) {
    await fetch(`${config.upstashUrl}/set/${encodeURIComponent(k)}/${encodeURIComponent(JSON.stringify(sig))}?EX=${30 * 24 * 3600}`, {
      headers: { Authorization: `Bearer ${config.upstashToken}` },
    });
  }
}

export async function listPanelSigs(jobId: string): Promise<StoredPanelSig[]> {
  const out: StoredPanelSig[] = [];
  if (hasKv()) {
    const res = await fetch(`${config.upstashUrl}/keys/${encodeURIComponent(`coldread:panel-sig:${jobId}:*`)}`, {
      headers: { Authorization: `Bearer ${config.upstashToken}` },
    });
    if (res.ok) {
      const data = (await res.json()) as { result?: string[] };
      for (const k of data.result ?? []) {
        const got = await fetch(`${config.upstashUrl}/get/${encodeURIComponent(k)}`, {
          headers: { Authorization: `Bearer ${config.upstashToken}` },
        });
        if (!got.ok) continue;
        const row = (await got.json()) as { result?: string | null };
        if (row.result) {
          try {
            out.push(JSON.parse(row.result) as StoredPanelSig);
          } catch {
            // ignore a corrupt row
          }
        }
      }
      return out;
    }
  }
  for (const [k, v] of mem) {
    if (k.startsWith(`coldread:panel-sig:${jobId}:`)) out.push(v);
  }
  return out;
}

export function __resetPanelSigMemory(): void {
  mem.clear();
}
