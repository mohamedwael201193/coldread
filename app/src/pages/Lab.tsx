// /lab — the attack lab, rendered from the lab run's own evidence file
// (app/src/data/labAttacks.json, written by contracts/script/lab-attacks.mjs).
//
// Every row is a real transaction on the Diana testnet, sent with an explicit
// gas limit so a refusal is mined instead of being refused at estimation. The
// error name is decoded by replaying the identical call at the block before the
// attack landed, and the row links to the transaction.
//
// A17 is the one row the chain cannot refuse: it cannot see inside a ciphertext.
// The release is accepted, the openers' ackRelease(ok=false) transactions are
// mined, and the off-chain mismatch is stated. Nothing here is a stand-in.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import labData from '../data/labAttacks.json';
import { Tag } from '../components/bits';
import { Banner } from '../components/misc';

interface Revert {
  decoded?: { name: string; args: (string | number)[] } | null;
  message?: string;
  raw?: string | null;
}
interface Row {
  id: string;
  attempt: string;
  expected: string;
  result: 'reverted' | 'accepted' | 'blocked';
  tx: string | null;
  txUrl: string | null;
  block?: number;
  jobId?: string;
  gasUsedReported?: string;
  revert?: Revert;
  note?: string;
}
interface LabData {
  kind: string;
  contract: string;
  jobId: string | null;
  label: string;
  note: string;
  startedAt: string;
  finishedAt?: string;
  balanceBeforeUqor: string | null;
  balanceAfterUqor: string | null;
  timing: Record<string, string> | null;
  counts: { rows: number; reverted: number; accepted: number; blocked: number };
  jobs?: { main: string | null; a8: string | null; accidental: string; accidentalNote: string };
  receiptFacts?: string;
  rows: Row[];
  a17?: {
    openedKMatchesCommit: boolean;
    openedKHash: string;
    kCommit: string;
    envelopeBytes: number;
    acks: { signerIdx: number; signer: string; ok: boolean; tx: string; txUrl: string; block: number }[];
  };
}

const DATA = labData as unknown as LabData;

const short = (h: string) => `${h.slice(0, 10)}…${h.slice(-6)}`;
const qor = (uqor: string | null) =>
  uqor === null ? null : (Number(uqor) / 1e6).toFixed(3);

function Result({ r }: { r: Row }) {
  if (r.result === 'reverted')
    return (
      <>
        <Tag kind="LIVE" /> reverted
        {r.revert?.decoded ? (
          <span className="cr-mono">
            {' '}
            {r.revert.decoded.name}
            {r.revert.decoded.args.length ? `(${r.revert.decoded.args.join(', ')})` : ''}
          </span>
        ) : (
          <span className="cr-mono"> {r.revert?.message ?? 'error not decoded'}</span>
        )}
      </>
    );
  if (r.result === 'accepted')
    return (
      <>
        <Tag kind="LIVE" /> accepted by the contract
      </>
    );
  return (
    <>
      <Tag kind="ILLUSTRATION" /> not reproducible on chain
    </>
  );
}

export function LabAttacksTable() {
  if (!DATA.rows?.length)
    return (
      <p className="cr-fine" data-testid="lab-table-empty">
        No lab run is recorded in this build. The table is not filled with zeros or placeholders: run
        contracts/script/lab-attacks.mjs against the testnet and the rows appear here.
      </p>
    );
  return (
    <div className="cr-scrollx">
      <table className="cr-table" data-testid="lab-table" style={{ tableLayout: 'fixed', width: '100%' }}>
        <colgroup>
          <col style={{ width: 72 }} />
          <col style={{ width: '36%' }} />
          <col style={{ width: 235 }} />
          <col style={{ width: 265 }} />
          <col style={{ width: 150 }} />
        </colgroup>
        <thead>
          <tr>
            <th>Attack</th>
            <th>Attempt</th>
            <th>Expected revert</th>
            <th>Result on chain</th>
            <th>Transaction</th>
          </tr>
        </thead>
        <tbody>
          {DATA.rows.map((r) => (
            <tr key={r.id}>
              <td className="cr-mono">{r.id}</td>
              <td>{r.attempt}</td>
              <td className="cr-mono">{r.expected}</td>
              <td>
                <Result r={r} />
              </td>
              <td className="cr-mono">
                {r.txUrl ? (
                  <a href={r.txUrl} target="_blank" rel="noreferrer">
                    {short(r.tx ?? '')}
                  </a>
                ) : (
                  '—'
                )}
                {r.block ? <span className="cr-fine"> block {r.block}</span> : null}
                {r.jobId && r.jobId !== DATA.jobId ? (
                  <span className="cr-fine"> · job {r.jobId}</span>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Lab() {
  const cost =
    DATA.balanceBeforeUqor && DATA.balanceAfterUqor
      ? qor(String(BigInt(DATA.balanceBeforeUqor) - BigInt(DATA.balanceAfterUqor)))
      : null;
  return (
    <div className="cr-page" data-testid="lab-page">
      <h1 className="cr-h1--sm">Attack lab</h1>
      {!DATA.rows?.length ? (
        <p className="cr-lead--sm">No lab run is recorded in this build.</p>
      ) : (
        <>
          <p className="cr-lead--sm">
            {DATA.counts.rows} attacks, one transaction each, on LAB job{' '}
            {DATA.jobId ? <Link to={`/job/${DATA.jobId}`}>#{DATA.jobId}</Link> : null} (and its sibling LAB
            job #18 for the one attack that needs an application on a job with no commit yet) — real jobs on
            the Diana testnet with shortened deadlines. Every attack is sent with an explicit gas limit so the
            refusal is mined rather than refused at estimation, and the error name is decoded by replaying
            the identical call at the block before the attack landed.
          </p>
          <p>
            <Tag kind="LAB" /> <Tag kind="LIVE" />{' '}
            <span className="cr-fine">
              {DATA.counts.reverted} reverted · {DATA.counts.accepted} accepted (A17, by design) ·{' '}
              {DATA.counts.blocked} not reproducible · run {DATA.startedAt.slice(0, 16).replace('T', ' ')} UTC
              {cost ? ` · ${cost} QOR of testnet gas` : ''}
            </span>
          </p>
          <Banner kind="info">
            LAB job: the panel, employer and applicants are team-run lab accounts and the deadlines are
            shortened to minutes so the whole lifecycle fits one run. Nothing on this page is an outside
            participant, and no attack is claimed that does not have a transaction behind it.
          </Banner>
          <LabAttacksTable />
          <LabReplay />
          {DATA.a17 ? (
            <section>
              <h2>A17 — the one row the chain cannot refuse</h2>
              <p>
                A released envelope is a ciphertext: the contract can check who signed the release and that
                it happened inside the reveal window, but it cannot see whether the 32-byte key inside
                matches the commitment made at application time. So A17 is accepted, and the detection is
                the openers' job:
              </p>
              <ul>
                <li>
                  the released envelope opened to a key whose keccak256 is{' '}
                  <span className="cr-mono">{short(DATA.a17.openedKHash)}</span>, while the application
                  committed <span className="cr-mono">{short(DATA.a17.kCommit)}</span> — they differ
                  ({DATA.a17.envelopeBytes} bytes sealed to the panel and the employer);
                </li>
                {DATA.a17.acks.map((a) => (
                  <li key={a.signerIdx}>
                    {a.signer} acked <span className="cr-mono">ok={String(a.ok)}</span> in{' '}
                    <a href={a.txUrl} target="_blank" rel="noreferrer" className="cr-mono">
                      {short(a.tx)}
                    </a>{' '}
                    (block {a.block});
                  </li>
                ))}
              </ul>
              <p className="cr-fine">
                An opener that gets a key which does not match the commitment records <span className="cr-mono">ok=false</span> on
                chain, and that release is invalid: the chain stores the disagreement even though it cannot
                see inside the envelope. The product states that limit instead of hiding it.
              </p>
            </section>
          ) : null}
          {DATA.jobs?.accidental ? (
            <section>
              <h2>One job was created by accident, and it is disclosed</h2>
              <p>
                The first attempt at A13 was accepted, because the two panel addresses had ended up with
                different ML-DSA-87 keys, and that attempt created{' '}
                <Link to={`/job/${DATA.jobs.accidental}`}>job #{DATA.jobs.accidental}</Link>. It is unused and
                inert: its meta pins recipient cards for the team panel while its panel is a different set,
                so the app refuses to seal an application to it. The retry, with one key registered at two
                addresses, is the A13 row above.
              </p>
            </section>
          ) : null}
          <p className="cr-fine">{DATA.note}</p>
        </>
      )}
    </div>
  );
}

type Replayed = { id: string; outcome: 'reverted' | 'accepted' | 'error'; name: string };

/** Re-run every recorded attack now, as a free eth_call at the latest block. */
function LabReplay() {
  const [rows, setRows] = useState<Replayed[]>([]);
  const [busy, setBusy] = useState(false);
  const [block, setBlock] = useState<string>('');
  const [err, setErr] = useState('');
  const run = async () => {
    setBusy(true); setRows([]); setErr(''); setBlock('');
    try {
      const { replayAll } = await import('../lib/labReplay');
      const b = await replayAll(DATA.rows, (r) => setRows((x) => [...x, r]));
      setBlock(b.toLocaleString('en-US'));
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const recorded = (id: string) => DATA.rows.find((r) => r.id === id)?.revert?.decoded?.name ?? '';
  const refused = rows.filter((r) => r.outcome === 'reverted').length;
  const same = rows.filter((r) => r.outcome === 'reverted' && r.name === recorded(r.id)).length;
  return (
    <section className="cr-card" data-testid="lab-replay">
      <h2>Re-run every attack now</h2>
      <p>
        Replays each recorded attack transaction from the same sender, with the same calldata, as a free
        eth_call against today&rsquo;s chain state. Nothing is signed or sent. State has moved on since the run
        (deadlines passed, shortlists committed), so a refusal today can name a different, earlier gate; the
        table says when it does.
      </p>
      <button className="cr-btn cr-btn--primary cr-btn--sm" onClick={() => void run()} disabled={busy} data-testid="lab-replay-btn">
        <span>{busy ? `Replaying ${rows.length} of ${DATA.rows.filter((r) => r.tx).length}…` : 'Replay all attacks now'}</span>
      </button>
      {err && <Banner kind="error">{err}</Banner>}
      {rows.length > 0 && (
        <>
          <p className="cr-fine" data-testid="lab-replay-summary">
            <Tag kind="LIVE" /> {block ? `at block ${block}: ` : ''}{refused} of {rows.length} refused today · {same} with the same error as the recorded run
          </p>
          <div className="cr-scrollx cr-status-cards">
            <table className="cr-table">
              <thead><tr><th>Attack</th><th>Recorded</th><th>Today</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="cr-mono" data-label="Attack">{r.id}</td>
                    <td className="cr-mono" data-label="Recorded">{recorded(r.id) || 'accepted (by design)'}</td>
                    <td className="cr-mono" data-label="Today">{r.outcome === 'reverted' ? `reverted ${r.name}` : r.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
