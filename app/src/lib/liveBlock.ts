// Live Diana block, polled (parent Round 3, finding 5): the block number
// shown anywhere must ADVANCE. The landing hero used to read it once on
// mount and every other surface (sidebar, footer) showed the frozen
// recorded snapshot 10,973,698 with no live attempt — so a re-test minutes
// apart saw the same number everywhere and the jobs page's "latest" read
// was false.
//
// Primary source is the Diana EVM RPC (eth_blockNumber — the true head,
// CORS-enabled). Fallback is the relayer API /api/health lastBlock: it
// advances too, but its node lags the head by tens of thousands of blocks
// (measured 2026-11-29: API 10,951,501 vs RPC 10,985,296), so it is only
// used when the RPC fails. displayBlock still clamps any live value below
// the recorded snapshot — a live number never moves backwards, and a
// snapshot value is never tagged LIVE.
import { useEffect, useState } from 'react';
import { latestBlock } from './chain';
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
    void read();
    const timer = setInterval(() => void read(), pollMs);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [pollMs]);
  const shown = displayBlock(live, SNAPSHOT.chain.latestBlock ?? 0);
  return { block: shown.block, live: shown.live, source: shown.live ? (viaApi ? 'api' : 'rpc') : 'snapshot' };
}
