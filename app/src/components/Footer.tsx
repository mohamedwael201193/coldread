// Site footer — one footer for every page (R2-05). The landing used to
// inline this markup while app pages had none at all. The block line takes
// the caller's live-block state as props so each page polls once — the
// caller already owns a useLiveBlock for its own status line.
import { Link } from 'react-router-dom';
import { SNAPSHOT } from '../lib/ledger';

// Slim one-line footer for the app shell: the dashboard already has the
// sidebar for navigation, so no link columns repeat here.
export function AppFooter({ block, live }: { block: number; live: boolean }) {
  return (
    <footer className="cr-footer cr-footer--slim">
      <div className="cr-footer__bar">
        <span>Testnet QOR has no monetary value · <Link to="/status">Status</Link> · <a href="https://github.com/mohamedwael201193/coldread">Source</a></span>
        {live ? (
          <span>chain 9800 · block {block.toLocaleString('en-US')} · live</span>
        ) : (
          <span>chain 9800 · snapshot block {(SNAPSHOT.chain.latestBlock ?? 0).toLocaleString('en-US')} · recorded {SNAPSHOT.capturedAt.slice(0, 16).replace('T', ' ')} UTC</span>
        )}
      </div>
    </footer>
  );
}

export function Footer({ block, live }: { block: number; live: boolean }) {
  return (
    <footer className="cr-footer">
      <div className="cr-wrap cr-footer__grid">
        <div>
          <strong className="cr-footer__brand">Coldread</strong>
          <p className="cr-footer__blurb">Blind hiring on QoreChain Diana testnet. Testnet QOR has no monetary value.</p>
          <Link className="cr-btn cr-btn--ghost" to="/jobs"><span>Open the app</span></Link>
        </div>
        <div className="cr-footer__col">
          <h3>Product</h3>
          <Link to="/jobs">Jobs</Link>
          <Link to="/apply/lab-1">Apply — LAB sample</Link>
          <Link to="/proof/lab-1">Proof</Link>
          <Link to="/lab">Lab</Link>
        </div>
        <div className="cr-footer__col">
          <h3>For judges</h3>
          <Link to="/judges">For judges</Link>
          <Link to="/lab">Attack lab</Link>
          <Link to="/proof/lab-1">Proof — LAB job</Link>
        </div>
        <div className="cr-footer__col">
          <h3>Resources</h3>
          <a href="https://github.com/mohamedwael201193/coldread">Source</a>
          <a href="https://build.qorechain.io">Build Before Q-Day</a>
          <a href="https://explore.qore.network/?network=testnet">Diana testnet explorer</a>
          <Link to="/status">Status</Link>
          <a href="https://github.com/mohamedwael201193/coldread/issues">Contact — GitHub issues</a>
          <p className="cr-footer__scope">Process proof, nothing more. Independence signals, not proof of distinct humans.</p>
        </div>
      </div>
      <div className="cr-wrap"><div className="cr-footer__bar">
        <span>© 2026 Coldread · Blind hiring on QoreChain</span>
        {live ? (
          <span>Diana testnet · chain 9800 · block {block.toLocaleString('en-US')} · live</span>
        ) : (
          <span>Diana testnet · chain 9800 · snapshot block {(SNAPSHOT.chain.latestBlock ?? 0).toLocaleString('en-US')} · recorded {SNAPSHOT.capturedAt.slice(0, 16).replace('T', ' ')} UTC</span>
        )}
      </div></div>
    </footer>
  );
}
