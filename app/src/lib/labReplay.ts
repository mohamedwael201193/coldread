// Replays every recorded attack transaction as a free eth_call at the latest
// block: same sender, same contract, same calldata. Nothing is sent and
// nothing is signed. Loaded only when the visitor presses the button.
import { decodeErrorResult, type Hex } from 'viem';
import { pub } from './chain';
import { COLDREAD_ABI } from './contract';

export interface ReplayResult { id: string; outcome: 'reverted' | 'accepted' | 'error'; name: string }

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

export async function replayAll(rows: { id: string; tx: string | null }[], onRow: (r: ReplayResult) => void): Promise<bigint> {
  const block = await pub.getBlockNumber();
  for (const row of rows) {
    if (!row.tx) continue;
    try {
      const t = await pub.getTransaction({ hash: row.tx as Hex });
      try {
        await pub.call({ account: t.from, to: t.to ?? undefined, data: t.input, blockNumber: block });
        onRow({ id: row.id, outcome: 'accepted', name: 'accepted today' });
      } catch (e) {
        onRow({ id: row.id, outcome: 'reverted', name: errName(e) });
      }
    } catch (e) {
      onRow({ id: row.id, outcome: 'error', name: e instanceof Error ? e.message.slice(0, 80) : 'read failed' });
    }
  }
  return block;
}
