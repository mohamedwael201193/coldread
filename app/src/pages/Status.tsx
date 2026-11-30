// Status page (/status): whether Coldread's moving parts are up right now.
// D5 (parent Round 4): the intro used to say "Live rows are read now"
// while every row showed RECORDED SNAPSHOT whenever Diana/API had not
// answered (yet) — intro and rows disagreed. The intro is now derived from
// the same state as the rows, so it can never disagree: it names exactly
// which of the two variable rows (relayer API, Diana RPC) is live right
// now and which is the recorded snapshot + timestamp. No loading state:
// the snapshot rows render instantly and live values swap in when they
// arrive (standing no-loading rule).
import { useQuery } from '@tanstack/react-query';
import { fetchHealth } from '../lib/api';
import { contractAddress, deployed } from '../lib/config';
import { SNAPSHOT, snapshotLabel } from '../lib/ledger';
import { useLiveBlock } from '../lib/liveBlock';
import { Tag } from '../components/bits';
import { Banner } from '../components/misc';

export function Status() {
  const q = useQuery({ queryKey: ['health'], queryFn: fetchHealth, retry: 1, staleTime: 30_000 });
  const blk = useLiveBlock();
  const api = q.data;
  // D5: intro derived from the same state as the rows — it names exactly
  // which rows are live right now and which are the recorded snapshot, so
  // intro and rows always agree (including while a live value is still on
  // its way in: "right now" describes what is displayed, not a verdict).
  const apiLive = !!api;
  const intro = apiLive && blk.live
    ? 'The relayer API and Diana RPC rows below were read just now.'
    : apiLive
      ? `The relayer API row below was read just now; the Diana RPC row is the recorded snapshot from ${SNAPSHOT.capturedAt}.`
      : blk.live
        ? `The Diana RPC row below was read just now; the relayer API row is the recorded snapshot from ${SNAPSHOT.capturedAt}.`
        : `Right now the rows below are the recorded snapshot from ${SNAPSHOT.capturedAt}; live values swap in when Diana and the relayer answer.`;
  return (
    <div className="cr-page" data-testid="status-page">
      <h1 className="cr-h1--sm">Status</h1>
      <p className="cr-lead--sm" data-testid="status-intro">
        Whether Coldread&rsquo;s moving parts are up right now. {intro}
      </p>
      {q.isError && (
        <Banner kind="warn">
          The relayer API did not answer — the rows below show the recorded snapshot from {SNAPSHOT.capturedAt}. {snapshotLabel(SNAPSHOT)}
        </Banner>
      )}
      {/* N-01: at <=900px this table becomes stacked cards (see index.css
        .cr-status-cards) — every Detail cell fully readable with no
        horizontal scroll. The data-labels are the card labels. */}
      <div className="cr-scrollx cr-status-cards">
        <table className="cr-table">
          <thead><tr><th>Part</th><th>State</th><th>Detail</th></tr></thead>
          <tbody>
            <tr>
              <td data-label="Part">Relayer API</td>
              <td data-label="State">{api ? <Tag kind="LIVE" /> : <Tag kind="SNAPSHOT" title={snapshotLabel(SNAPSHOT)} />}</td>
              <td data-label="Detail">
                {api
                  ? <>ok: {String(api.ok ?? '—')} · rpcOk: {String(api.rpcOk ?? '—')}{api.lastBlock ? <> · API last block {Number(api.lastBlock).toLocaleString('en-US')}</> : null}</>
                  : <>No answer — recorded snapshot {SNAPSHOT.capturedAt}.</>}
              </td>
            </tr>
            <tr>
              <td data-label="Part">Diana RPC · chain 9800</td>
              <td data-label="State">{blk.live ? <Tag kind="LIVE" /> : <Tag kind="SNAPSHOT" title={snapshotLabel(SNAPSHOT)} />}</td>
              <td data-label="Detail">
                {blk.live
                  ? <>Block {blk.block.toLocaleString('en-US')} · live{blk.source === 'api' ? ' (via API fallback — its node lags the head)' : ''}</>
                  : <>Block {blk.block.toLocaleString('en-US')} · recorded snapshot {SNAPSHOT.capturedAt}.</>}
              </td>
            </tr>
            <tr>
              <td data-label="Part">Contract</td>
              <td data-label="State"><Tag kind={deployed ? 'LIVE' : 'SNAPSHOT'} title={snapshotLabel(SNAPSHOT)} /></td>
              <td data-label="Detail">{deployed ? <>Deployed at {contractAddress}</> : <>Not deployed yet — no live jobs, no live applications. Recorded snapshot {SNAPSHOT.capturedAt}.</>}</td>
            </tr>
            {!(apiLive && blk.live) && <tr>
              <td data-label="Part">Recorded snapshot</td>
              <td data-label="State"><Tag kind="SNAPSHOT" title={snapshotLabel(SNAPSHOT)} /></td>
              <td data-label="Detail">{SNAPSHOT.capturedAt} · {(SNAPSHOT as unknown as { capturedHow?: string }).capturedHow ?? ''}</td>
            </tr>}
          </tbody>
        </table>
      </div>
      <section className="cr-card">
        <h2>Contact</h2>
        <p>
          Questions, a bug, or a security report: open an issue on GitHub — that is the project&rsquo;s
          contact route. There is no email address for the project; anything sent elsewhere is not us.
        </p>
        <a className="cr-btn cr-btn--ghost" href="https://github.com/mohamedwael201193/coldread/issues"><span>Open an issue on GitHub</span></a>
      </section>
    </div>
  );
}
