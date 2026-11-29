// Status page (/status): whether Coldread's moving parts are up right now.
// Live rows are read now (API health + Diana RPC block, both polled);
// anything the API does not answer falls back to the recorded snapshot
// and says so. No loading state: the snapshot rows render instantly and
// live values swap in when they arrive (standing no-loading rule).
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
  return (
    <div className="cr-page" data-testid="status-page">
      <h1 className="cr-h1--sm">Status</h1>
      <p className="cr-lead--sm">
        Whether Coldread&rsquo;s moving parts are up right now. Live rows are read now; snapshot rows say so.
      </p>
      {q.isError && (
        <Banner kind="warn">
          The relayer API did not answer — the rows below show the recorded snapshot from {SNAPSHOT.capturedAt}. {snapshotLabel(SNAPSHOT)}
        </Banner>
      )}
      <div className="cr-scrollx">
        <table className="cr-table">
          <thead><tr><th>Part</th><th>State</th><th>Detail</th></tr></thead>
          <tbody>
            <tr>
              <td>Relayer API</td>
              <td>{api ? <Tag kind="LIVE" /> : <Tag kind="SNAPSHOT" title={snapshotLabel(SNAPSHOT)} />}</td>
              <td>
                {api
                  ? <>ok: {String(api.ok ?? '—')} · rpcOk: {String(api.rpcOk ?? '—')}{api.lastBlock ? <> · API last block {Number(api.lastBlock).toLocaleString('en-US')}</> : null}</>
                  : <>No answer — recorded snapshot {SNAPSHOT.capturedAt}.</>}
              </td>
            </tr>
            <tr>
              <td>Diana RPC · chain 9800</td>
              <td>{blk.live ? <Tag kind="LIVE" /> : <Tag kind="SNAPSHOT" title={snapshotLabel(SNAPSHOT)} />}</td>
              <td>
                {blk.live
                  ? <>Block {blk.block.toLocaleString('en-US')} · live{blk.source === 'api' ? ' (via API fallback — its node lags the head)' : ''}</>
                  : <>Block {blk.block.toLocaleString('en-US')} · recorded snapshot {SNAPSHOT.capturedAt}.</>}
              </td>
            </tr>
            <tr>
              <td>Contract</td>
              <td><Tag kind={deployed ? 'LIVE' : 'SNAPSHOT'} title={snapshotLabel(SNAPSHOT)} /></td>
              <td>{deployed ? <>Deployed at {contractAddress}</> : <>Not deployed yet — no live jobs, no live applications. Recorded snapshot {SNAPSHOT.capturedAt}.</>}</td>
            </tr>
            <tr>
              <td>Recorded snapshot</td>
              <td><Tag kind="SNAPSHOT" title={snapshotLabel(SNAPSHOT)} /></td>
              <td>{SNAPSHOT.capturedAt} · {(SNAPSHOT as unknown as { capturedHow?: string }).capturedHow ?? ''}</td>
            </tr>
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
