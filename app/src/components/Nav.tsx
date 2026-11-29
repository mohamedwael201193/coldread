// Fixed full-width bar nav (64px) + ink menu sheet on mobile. The earlier
// morphing pill (framer-motion `layout` + spring toggling a full-width bar
// into a centered pill) was broken live: framer-motion writes its own inline
// transform, overriding the CSS translateX(-50%) centering, so the pill
// settled shifted right with its CTA cut off the viewport at both 1440 and
// 390. No scroll state, no layout animation: the bar is the nav identity.
import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { Link } from 'react-router-dom';

export function Nav({ links, appHref, live = false }: { links: readonly [string, string][]; appHref: string; live?: boolean }) {
  const [open, setOpen] = useState(false);
  // Section anchors scroll programmatically and keep the URL untouched
  // (a plain href="#story" would also scroll, but Lenis owns wheel
  // scrolling, so scrollIntoView keeps the motion consistent).
  const scrollToId = (href: string) => {
    document.querySelector(href)?.scrollIntoView({ behavior: 'smooth' });
  };
  return (
    <>
      <header className="cr-nav">
        <Link to="/" className="cr-nav__brand" aria-label="Coldread home">
          <span className="cr-mark" aria-hidden>
            <svg viewBox="0 0 24 24" width="20" height="20"><rect x="2" y="6" width="20" height="13" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M2 7l10 7 10-7" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
          </span>
          Coldread
        </Link>
        <nav className="cr-nav__links" aria-label="Sections">
          {links.map(([label, href]) => (
            href.startsWith('/') ? (
              <Link key={href} to={href}>{label}</Link>
            ) : (
              <a key={href} href={href} onClick={(e) => { e.preventDefault(); scrollToId(href); }}>{label}</a>
            )
          ))}
        </nav>
        <div className="cr-nav__end">
          {/* Round 5, Fix 6: the green dot reads as "live" — it renders
            only once the live read has actually landed (live prop, from
            the page's useLiveBlock). While the value is the recorded
            snapshot there is no dot at all. */}
          <span className="cr-nav__net" data-testid="topnav-net" title={live ? 'Diana testnet · live block' : 'Diana testnet · recorded snapshot'}>{live ? <i className="cr-dot" /> : null}Diana testnet</span>
          <Link className="cr-btn cr-btn--primary cr-btn--sm" to={appHref}><span>Open the app</span></Link>
          <button className="cr-nav__menu" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}>
            <i /><i />
          </button>
        </div>
      </header>
      <AnimatePresence>
        {open && (
          <motion.div
            className="cr-sheet"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          >
            <button className="cr-sheet__close" onClick={() => setOpen(false)}>Close</button>
            {links.map(([label, href], i) => (
              href.startsWith('/') ? (
                <motion.span
                  key={href}
                  initial={{ y: 12, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.05 + i * 0.04 }}
                >
                  <Link to={href} onClick={() => setOpen(false)}>{label}</Link>
                </motion.span>
              ) : (
                <motion.a
                  key={href}
                  href={href}
                  onClick={(e) => { e.preventDefault(); setOpen(false); scrollToId(href); }}
                  initial={{ y: 12, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.05 + i * 0.04 }}
                >
                  {label}
                </motion.a>
              )
            ))}
            <Link className="cr-btn cr-btn--light" to={appHref} onClick={() => setOpen(false)}><span>Open the app</span></Link>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
