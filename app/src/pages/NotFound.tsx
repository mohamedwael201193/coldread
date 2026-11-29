// 404 page — rendered by the client router for every path with no route
// (the App.tsx catch-all, inside AppShell so the sidebar and footer stay).
// Honest and on-brand: it says the page does not exist, shows the address
// that was asked for, and links onward. It never renders the landing page:
// a missing page is a missing page, not the homepage.
import { Link, useLocation } from 'react-router-dom';

export function NotFound() {
  const { pathname } = useLocation();
  return (
    <div className="cr-page" data-testid="not-found-page">
      <h1 className="cr-h1--sm">Page not found</h1>
      <p className="cr-lead--sm">
        There is no page at <span className="cr-mono">{pathname}</span>. It may have moved, or the link
        may have a typo — nothing is hidden here, the address simply does not exist.
      </p>
      <p>
        <Link className="cr-btn cr-btn--primary" to="/jobs"><span>Browse jobs</span></Link>{' '}
        <Link className="cr-btn cr-btn--ghost" to="/lab"><span>Attack lab</span></Link>{' '}
        <Link className="cr-btn cr-btn--ghost" to="/proof"><span>Proof</span></Link>{' '}
        <Link className="cr-btn cr-btn--ghost" to="/"><span>Home</span></Link>
      </p>
    </div>
  );
}
