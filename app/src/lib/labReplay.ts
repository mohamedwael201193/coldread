// Replays every recorded attack as a free eth_call at the block just before it
// originally landed: same sender, same contract, same calldata. At that block
// the check each attack was aimed at is still reachable, so the result shows
// whether that exact check stops it (not just that the job has since closed).
// Controls: the honest transactions of the same lab run, found from the
// contract's own logs, replayed the same way; they must be accepted.
// Nothing is sent and nothing is signed. Loaded only when the button is pressed.
import { decodeErrorResult, decodeEventLog, type Hex } from 'viem';
import { pub } from './chain';
import { COLDREAD_ABI } from './contract';
import { COLDREAD_ADDRESS } from './config';

export interface ReplayResult {
  id: string;
  outcome: 'reverted' | 'accepted' | 'error';
  name: string;
  atBlock?: number;
  tx?: string;
}

function errName(e: unknown): string {
  let cur = e as { data?: unknown; cause?: unknown; shortMessage?: string } | undefined;
  for (let i = 0; i < 6 && cur; i++) {
    const d = (cur as { data?: unknown }).data;
    const raw = typeof d === 'string' ? d : (d as { data?: string } | undefined)?.data;
    if (typeof raw === 'string' && raw.startsWith('0x') && raw.length >= 10) {
      try { return decodeErrorResult({ abi: COLDREAD_ABI as never, data: raw as Hex }).errorName; } catch { return `selector ${raw.slice(0, 10)}`; }
    }
    cur = cur.cause as typeof cur;
  }
  return (e as { shortMessage?: string })?.shortMessage ?? 'reverted, no error data';
}

async function replayTx(id: string, hash: Hex, atBlock: number): Promise<ReplayResult> {
  try {
    const t = await pub.getTransaction({ hash });
    try {
      await pub.call({ account: t.from, to: t.to ?? undefined, data: t.input, blockNumber: BigInt(atBlock) });
      return { id, outcome: 'accepted', name: 'accepted', atBlock, tx: hash };
    } catch (e) {
      return { id, outcome: 'reverted', name: errName(e), atBlock, tx: hash };
    }
  } catch (e) {
    return { id, outcome: 'error', name: e instanceof Error ? e.message.slice(0, 80) : 'read failed', atBlock, tx: hash };
  }
}

/** Each attack at (its block - 1). */
export async function replayAll(rows: { id: string; tx: string | null; block?: number }[], onRow: (r: ReplayResult) => void): Promise<void> {
  for (const row of rows) {
    if (!row.tx || !row.block) continue;
    onRow(await replayTx(row.id, row.tx as Hex, row.block - 1));
  }
}

/** Honest transactions from the same run (one per event type), each at (its block - 1). */
export async function replayControls(fromBlock: number, toBlock: number, exclude: Set<string>, onRow: (r: ReplayResult) => void): Promise<void> {
  const logs = await pub.getLogs({ address: COLDREAD_ADDRESS as Hex, fromBlock: BigInt(fromBlock), toBlock: BigInt(toBlock) });
  const seen = new Set<string>();
  const picks: { name: string; tx: Hex; block: number }[] = [];
  for (const l of logs) {
    let name = '';
    try { name = String((decodeEventLog({ abi: COLDREAD_ABI as never, data: l.data, topics: l.topics }) as { eventName?: unknown }).eventName ?? ''); } catch { continue; }
    if (seen.has(name) || !l.transactionHash || l.blockNumber == null || exclude.has(l.transactionHash.toLowerCase())) continue;
    seen.add(name);
    picks.push({ name, tx: l.transactionHash, block: Number(l.blockNumber) });
  }
  for (const p of picks) onRow(await replayTx(p.name, p.tx, p.block - 1));
}
