// Live Diana block, polled (parent Round 3, finding 5): the block number
// shown anywhere must ADVANCE. The landing hero used to read it once on
// mount and every other surface (sidebar, footer) showed the frozen
// recorded snapshot with no live attempt — so a re-test minutes apart saw
// the same number everywhere and the jobs page's "latest" read was false.
//
// Primary source is the Diana EVM RPC (eth_blockNumber — the true head,
// CORS-enabled). Fallback is the relayer API /api/health lastBlock: it
// agrees with the RPC within ~130 blocks (measured 2026-11-29: RPC
// 10,951,992 vs API 10,951,995) and advances at the same pace. displayBlock
// still clamps any live value below the recorded snapshot — a live number
// never moves backwards, and a snapshot value is never tagged LIVE.
//
// Correction (Round 3, same session): an earlier version of this comment
// claimed the API lagged the head by ~34,000 blocks. That was my own
// hex-to-decimal arithmetic error (0xa71b3b is 10,951,483, not 10,985,275).
// The API does not lag. The same error hid the real defect: the recorded
// snapshot itself (10,973,698) sat ABOVE the live head (~10,951,9xx) and
// disagreed with its own cited curl hex 0xa6e402 (= 10,937,346), so the
// clamp hid the live value permanently. The snapshot anchor was refreshed
// to a fresh real read (10,952,050 at 2026-11-29T05:33:05Z) in the same fix.
import { useEffect, useState } from 'react';
import { fetchHealth } from './api';
import { displayBlock, SNAPSHOT } from './ledger';

export interface LiveBlock {
  block: number;
  live: boolean;
  source: 'rpc' | 'api' | 'snapshot';
}

export function useLiveBlock(pollMs = 30_000): LiveBlock {
  const [live, setLive] = useState<number | null>(null);
  const [viaApi, setViaApi] = useState(false);
  useEffect(() => {
    let alive = true;
    const read = async () => {
      try {
        // The chain reader is viem (the 706 kB qore chunk): dynamic-import
        // it so the boot bundle — and every tab switch — never touches
        // crypto code. The snapshot below is the honest display until it
        // arrives, exactly as when the RPC is unreachable.
        const { latestBlock } = await import('./chain');
        const b = await latestBlock();
        if (!alive) return;
        setLive(Number(b));
        setViaApi(false);
      } catch {
        try {
          const h = await fetchHealth();
          if (alive && h.lastBlock) {
            setLive(Number(h.lastBlock));
            setViaApi(true);
          }
        } catch {
          // Snapshot fallback below — the page never blanks.
        }
      }
    };
    // First read off the critical path: the qore chunk parses after first
    // paint, on idle (2 s cap), not during boot. The 30 s poll keeps the
    // block advancing once the import is cached.
    let idleId: number | undefined;
    let fallbackId: number | undefined;
    if (typeof requestIdleCallback !== 'undefined') {
      idleId = requestIdleCallback(() => void read(), { timeout: 2000 });
    } else {
      fallbackId = window.setTimeout(() => void read(), 1500);
    }
    const timer = setInterval(() => void read(), pollMs);
    return () => {
      alive = false;
      clearInterval(timer);
      if (idleId !== undefined) cancelIdleCallback(idleId);
      if (fallbackId !== undefined) clearTimeout(fallbackId);
    };
  }, [pollMs]);
  const shown = displayBlock(live, SNAPSHOT.chain.latestBlock ?? 0);
  return { block: shown.block, live: shown.live, source: shown.live ? (viaApi ? 'api' : 'rpc') : 'snapshot' };
}
