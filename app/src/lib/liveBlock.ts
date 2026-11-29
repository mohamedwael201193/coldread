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
//
// D3 (parent Round 4 re-test, 2026-11-29): the poll existed, but each page
// mounted its own hook instance with its own state, no shared cache, and
// the first read was deferred to requestIdleCallback behind a 706 kB chunk
// import — so /jobs could still show the snapshot (10,952,050, 05:33 UTC)
// while the landing, polled seconds later, already showed live
// (10,958,323): a stale value next to a live one. And a failed read waited
// the full 30 s poll before retrying. Fix (Round 4, Builder 3): the last
// live value is shared module-wide, so every later mount starts live the
// moment any instance has read it; the first read starts on mount, not on
// idle (the dynamic import is async and never blocks paint — the snapshot
// still renders instantly meanwhile); a failed read retries in 5 s instead
// of waiting for the next 30 s tick. Choice: live polling, strengthened —
// NOT a build-time-only snapshot, because the RPC is CORS-enabled and the
// API fallback both answer from the browser. The snapshot stays only as
// the honestly-labelled fallback, refreshed at deploy time (see
// src/data/snapshot.json) so the clamp window stays minutes, not hours.
import { useEffect, useRef, useState } from 'react';
import { fetchHealth } from './api';
import { displayBlock, SNAPSHOT } from './ledger';

export interface LiveBlock {
  block: number;
  live: boolean;
  source: 'rpc' | 'api' | 'snapshot';
}

// Shared across every hook instance in the tab (AppShell sidebar/footer,
// landing hero, /status): once any instance has a live value, a later
// mount — e.g. navigating landing → /jobs — starts live instead of
// re-showing the snapshot until its own first read lands. D3.
let sharedLive: number | null = null;
let sharedViaApi = false;

const RETRY_MS = 5_000;

export function useLiveBlock(pollMs = 30_000): LiveBlock {
  const [live, setLive] = useState<number | null>(() => sharedLive);
  const [viaApi, setViaApi] = useState(() => sharedViaApi);
  const retryId = useRef<number | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    const clearRetry = () => {
      if (retryId.current !== undefined) {
        clearTimeout(retryId.current);
        retryId.current = undefined;
      }
    };
    const noteLive = (b: number, api: boolean) => {
      sharedLive = b;
      sharedViaApi = api;
      if (!alive) return;
      clearRetry();
      setLive(b);
      setViaApi(api);
    };
    const read = async () => {
      try {
        // The chain reader is viem (the 706 kB qore chunk): dynamic-import
        // it so the boot bundle — and every tab switch — never touches
        // crypto code. The snapshot below is the honest display until it
        // arrives, exactly as when the RPC is unreachable.
        const { latestBlock } = await import('./chain');
        const b = await latestBlock();
        noteLive(Number(b), false);
      } catch {
        try {
          const h = await fetchHealth();
          if (h.lastBlock) {
            noteLive(Number(h.lastBlock), true);
            return;
          }
          throw new Error('API health has no lastBlock');
        } catch {
          // Snapshot fallback below — the page never blanks. Retry soon
          // (5 s), not at the next 30 s poll: a transient failure must not
          // leave a page on the snapshot for half a minute. D3.
          if (alive && retryId.current === undefined) {
            retryId.current = window.setTimeout(() => {
              retryId.current = undefined;
              void read();
            }, RETRY_MS);
          }
        }
      }
    };
    // First read on mount, not on idle: the import + fetch are async, so
    // first paint is unaffected, and the page goes live ~2 s sooner than
    // the old requestIdleCallback deferral. The 30 s poll keeps the block
    // advancing once the import is cached.
    void read();
    const timer = setInterval(() => void read(), pollMs);
    return () => {
      alive = false;
      clearInterval(timer);
      clearRetry();
    };
  }, [pollMs]);
  const shown = displayBlock(live, SNAPSHOT.chain.latestBlock ?? 0);
  return { block: shown.block, live: shown.live, source: shown.live ? (viaApi ? 'api' : 'rpc') : 'snapshot' };
}
