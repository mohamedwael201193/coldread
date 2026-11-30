// /check/:hash — one transaction, read from Diana on this visit.
import { Link, useParams } from 'react-router-dom';
import { addrUrl, contractAddress, dashTxUrl, isEvmHash } from '../lib/config';
import { useTx } from '../lib/live';
import { Tag } from '../components/bits';
import { Banner, BackLink } from '../components/misc';

export function Check() {
  const { hash = '' } = useParams();
  const valid = isEvmHash(hash);
  const q = useTx(valid ? hash : '0x');
  return (
    <div className="cr-page" data-testid="check-page">
      <BackLink to="/judges">For judges</BackLink>
      <h1 className="cr-h1--sm">Check a transaction</h1>
      <p className="cr-mono" style={{ overflowWrap: 'anywhere' }}>{hash}</p>
      {!valid && <Banner kind="warn">That is not a transaction hash (0x followed by 64 hex characters).</Banner>}
      {valid && q.isLoading && <Banner kind="info">Reading Diana…</Banner>}
      {valid && q.isError && <Banner kind="warn">The chain read did not answer, so this transaction cannot be shown right now.</Banner>}
      {valid && q.data && !q.data.found && <Banner kind="info">Diana has no transaction with this hash.</Banner>}
      {valid && q.data?.found && (
        <section className="cr-card">
          <p><Tag kind="LIVE" /></p>
          <ul>
            <li>Status: <b>{q.data.status ?? 'pending'}</b></li>
            {q.data.blockNumber !== undefined && <li>Block {q.data.blockNumber.toLocaleString('en-US')}</li>}
            <li>From <span className="cr-mono">{q.data.from}</span></li>
            <li>
              To{' '}
              {q.data.to ? (
                <>
                  <span className="cr-mono">{q.data.to}</span>
                  {q.data.toContract ? ` (the Coldread contract ${contractAddress})` : ''}
                </>
              ) : (
                'contract creation — this transaction deployed the contract'
              )}
            </li>
            {q.data.fn && <li>Function: <span className="cr-mono">{q.data.fn}</span></li>}
            {q.data.gasUsed !== undefined && <li>Gas used {q.data.gasUsed.toLocaleString('en-US')} · {q.data.logs} log{q.data.logs === 1 ? '' : 's'}</li>}
          </ul>
          <p>
            <a href={addrUrl(contractAddress)}>The Coldread contract on the explorer</a>{' '}
            <span style={{ color: '#6b7280', fontSize: 13 }}>
              (Mainnet by default; click Testnet once in the explorer header)
            </span>{' '}
            · <Link to="/jobs">Jobs</Link>
          </p>
          <p style={{ color: '#6b7280', fontSize: 13, lineHeight: 1.6 }}>
            The standalone explorer renders Cosmos transaction hashes only, so it cannot open an EVM hash like this one.{' '}
            <a href={dashTxUrl(hash)} target="_blank" rel="noreferrer">Open it on the Dashboard explorer</a> and click
            Testnet once in its header. The details above are read straight from the chain RPC (chain 9800), on this visit.
          </p>
        </section>
      )}
    </div>
  );
}
