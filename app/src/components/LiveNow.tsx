// "Live on Diana now": the counts a visitor should see in ten seconds, each
// read from the contract's events in this tab (lib/liveStats). The attack
// row is the recorded lab run, labelled as such, with its live replay link.
import { Link } from 'react-router-dom';
import { useChainStats } from '../lib/liveStats';
import { SOURCE_URL } from '../lib/config';
import { Tag } from './bits';
// Recorded lab run (app/src/data/labAttacks.json counts; test/liveNow.test.ts
// keeps these equal). Not imported here: the JSON is 26 KB and this is eager.
export const LAB_COUNTS = { rows: 22, reverted: 21 } as const;

const n = (x: number) => x.toLocaleString('en-US');

export function LiveNow({ compact = false }: { compact?: boolean }) {
  const q = useChainStats();
  const s = q.data;
  const v = (x: number | undefined) => (s && x !== undefined ? n(x) : q.isError ? '—' : '…');
  const tiles: [string, string, string][] = [
    [v(s?.jobs), 'jobs posted', 'each one signed by its employer with ML-DSA-87'],
    [v(s?.applications), 'applications sealed', s ? `${n(Math.round(s.sealedBytesOnChain / 1024))} KB of ciphertext on chain, 0 plaintext names` : 'ciphertext only'],
    [v(s?.scoreCommits), 'blind score commits', s ? `${n(s.scoreReveals)} revealed so far, each re-hashing to its signed commit` : 'commit, then reveal'],
    [v(s?.shortlists), 'shortlists signed on chain', s ? `${n(s.shortlistSignatures)} panel signatures, k of n, checked by 0x0A01` : 'k-of-n panel signatures'],
    [v(s?.namesOpenedByEmployer), 'names opened', 'each only after its shortlist block, by the employer in the browser'],
    [v(s?.neverOpenable), 'names still sealed', 'no key released: the chain holds only ciphertext and a hash'],
    [v(s?.mldsaVerifiedOnChain), 'ML-DSA-87 signatures verified by the chain', 'pqcVerify precompile, in successful transactions'],
  ];
  return (
    <section className={`cr-livenow${compact ? ' cr-livenow--compact' : ''}`} data-testid="live-now" aria-live="polite">
      <div className="cr-livenow__head">
        <p className="cr-kicker">Live on Diana now {s ? <Tag kind="LIVE" /> : null}</p>
        <p className="cr-livenow__src cr-mono">
          {s
            ? `read in this tab from the Diana RPC · ${n(s.events)} contract events up to block ${n(s.head)} · ${(s.ms / 1000).toFixed(1)} s · ${s.readAt}`
            : q.isError ? 'the chain read did not answer, so no count is shown' : 'reading every contract event from the chain…'}
        </p>
      </div>
      <div className="cr-livenow__grid">
        {tiles.map(([num, label, sub]) => (
          <div key={label} className="cr-livenow__tile">
            <strong className="cr-livenow__num">{num}</strong>
            <span className="cr-livenow__label">{label}</span>
            <span className="cr-livenow__sub">{sub}</span>
          </div>
        ))}
        <div className="cr-livenow__tile">
          <strong className="cr-livenow__num">{LAB_COUNTS.reverted} of {LAB_COUNTS.rows}</strong>
          <span className="cr-livenow__label">attack transactions refused</span>
          <span className="cr-livenow__sub"><Tag kind="RECORDED" /> the 22nd is accepted by design and flagged on chain · <Link to="/lab">replay them now</Link></span>
        </div>
      </div>
      <p className="cr-livenow__foot">
        Same numbers from a terminal: <code>node tools/live-stats.mjs</code> (<a href={`${SOURCE_URL}/blob/main/tools/live-stats.mjs`} target="_blank" rel="noreferrer">source</a>).
        The accounts are Coldread-operated test accounts; <a href={`${SOURCE_URL}/tree/main/evidence`} target="_blank" rel="noreferrer">evidence/independence-&lt;job&gt;.json</a> says who held each role.
      </p>
    </section>
  );
}
