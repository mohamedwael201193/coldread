// App shell: one active chrome per breakpoint (SKILL.md §7). Desktop /
// tablet: collapsible sidebar with a CSS active pill (no framer-motion
// layoutId spring — the spring re-measured the sidebar and kept animating
// ~635ms after every tab switch, which is the tail users felt as a slow
// switch). Mobile: slim top header + fixed 5-slot bottom tab bar. Never
// both in the DOM, so every data-testid appears once.
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AppFooter } from './Footer';
import { SNAPSHOT } from '../lib/ledger';
import { useLiveBlock } from '../lib/liveBlock';

export const TABS = [
  { to: '/jobs', label: 'Jobs', mobileLabel: 'Jobs', testid: 'tab-jobs' },
  { to: '/me', label: 'My applications', mobileLabel: 'My apps', testid: 'tab-me' },
  { to: '/reviewer', label: 'Reviewer', mobileLabel: 'Reviewer', testid: 'tab-reviewer' },
  { to: '/employer', label: 'Employer', mobileLabel: 'Employer', testid: 'tab-employer' },
  { to: '/judges', label: 'Judges', mobileLabel: 'Judges', testid: 'tab-judges' },
  { to: '/proof/lab-1', label: 'Proof', mobileLabel: 'Proof', testid: 'tab-proof' },
  { to: '/lab', label: 'Lab', mobileLabel: 'Lab', testid: 'tab-lab' },
] as const;

function useBreakpoint() {
  const [bp, setBp] = useState<'mobile' | 'tablet' | 'desktop'>(() =>
    typeof window === 'undefined' ? 'desktop' : window.innerWidth < 768 ? 'mobile' : window.innerWidth < 1024 ? 'tablet' : 'desktop',
  );
  useEffect(() => {
    const on = () => setBp(window.innerWidth < 768 ? 'mobile' : window.innerWidth < 1024 ? 'tablet' : 'desktop');
    addEventListener('resize', on);
    return () => removeEventListener('resize', on);
  }, []);
  return bp;
}

export function AppShell() {
  const bp = useBreakpoint();
  const loc = useLocation();
  const blk = useLiveBlock();
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('cr-sidebar') === 'collapsed'; } catch { return false; }
  });
  const toggle = () => {
    setCollapsed((c) => {
      try { localStorage.setItem('cr-sidebar', c ? 'open' : 'collapsed'); } catch { /* ignore */ }
      return !c;
    });
  };
  const isMobile = bp === 'mobile';
  return (
    <div className={`cr-shell ${isMobile ? 'is-mobile' : 'is-desktop'}`}>
      {!isMobile && (
        <aside className={`cr-side ${collapsed ? 'is-collapsed' : ''}`} data-testid="sidebar">
          <Link to="/" className="cr-side__brand">
            <span className="cr-mark" aria-hidden>
              <svg viewBox="0 0 24 24" width="20" height="20"><rect x="2" y="6" width="20" height="13" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M2 7l10 7 10-7" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
            </span>
            {!collapsed && <span>Coldread</span>}
          </Link>
          <nav aria-label="App">
            {TABS.map((t) => (
              <NavLink key={t.to} to={t.to} data-testid={t.testid} className={({ isActive }) => `cr-side__link${isActive ? ' is-active' : ''}`}>
                <span className="cr-side__label">{t.label}</span>
              </NavLink>
            ))}
            <span className="cr-side__sep" aria-hidden />
          </nav>
          <button className="cr-side__collapse" onClick={toggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? '»' : '«'}
          </button>
          {/* N-03: the second line used to read "block 10,952,050 ·
            recorded 2026-11-29 05:33 UTC" and wrapped with "UTC" orphaned
            alone on its own line in the 224px sidebar. Short form here —
            the full timestamp lives in the title, and the footer carries
            the full label too.
            Round 5, Fix 4: the visible state line now carries the
            snapshot TIME ("snapshot 08:11 UTC"), and the block line
            carries the "· snapshot" qualifier itself — at first paint
            the sidebar must not show a bare block number that reads as
            current. */}
          <div className="cr-side__status">
            <span>Diana 9800 · {blk.live ? 'live' : `snapshot ${SNAPSHOT.capturedAt.slice(11, 16)} UTC`}</span>
            <span
              className="cr-mono"
              title={
                blk.live
                  ? 'Diana testnet · live block'
                  : `Recorded snapshot ${SNAPSHOT.capturedAt.slice(0, 16).replace('T', ' ')} UTC`
              }
            >
              {`block ${blk.block.toLocaleString('en-US')}${blk.live ? ' · live' : ' · snapshot'}`}
            </span>
          </div>
        </aside>
      )}
      {isMobile && (
        <>
          <header className="cr-mtop" data-testid="mobile-top">
            <Link to="/" className="cr-mtop__brand">Coldread</Link>
            {/* R2-09: the block label was absent on mobile app pages — the
              desktop sidebar shows it, the tab bar shows only tab labels.
              Compact live/snapshot block here; the footer carries the
              full label. */}
            {/* N-05 (J2 Round 5): the snapshot qualifier used to live ONLY in
              the title tooltip — invisible on touch — while the live-green
              dot always showed, so a recorded snapshot read as "live" on
              mobile. Now the state is visible text, mirroring the desktop
              sidebar: green dot + "· live" only when actually live, plain
              "· snapshot" otherwise. Same shared useLiveBlock state. */}
            <span className="cr-mtop__net" title={blk.live ? 'Diana testnet · live block' : 'Diana testnet · recorded snapshot'}>{blk.live ? <i className="cr-dot" /> : null}Diana · {blk.block.toLocaleString('en-US')}{blk.live ? ' · live' : ' · snapshot'}</span>
          </header>
          <nav className="cr-tabbar" aria-label="App" data-testid="tabbar">
            {TABS.map((t) => (
              <NavLink key={t.to} to={t.to} data-testid={t.testid} className={({ isActive }) => `cr-tab${isActive ? ' is-active' : ''}`} aria-current={loc.pathname === t.to ? 'page' : undefined}>
                {t.mobileLabel}
              </NavLink>
            ))}
          </nav>
        </>
      )}
      {/* R2-05: app pages had no footer at all. The footer spans the main
        column below the page; the shell's mobile bottom padding keeps the
        fixed tab bar from covering it. */}
      <div className="cr-content">
        <main className="cr-main" id="main"><Outlet /></main>
        <AppFooter block={blk.block} live={blk.live} />
      </div>
    </div>
  );
}
